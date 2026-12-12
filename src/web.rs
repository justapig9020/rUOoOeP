//! Browser adapter. The same simulation is exercised by native regression tests.
use crate::core::processor::Processor;
use crate::functional_units::factory::{Factory, Function, MemFunction};
use crate::snapshot::MachineSnapshot;
use crate::virtual_machine::Machine;
#[cfg(target_arch = "wasm32")]
use wasm_bindgen::prelude::*;

pub struct Simulation {
    machine: Machine,
    cycle: usize,
    failed: Option<String>,
}

impl Simulation {
    pub fn new(source: &str, arithmetic_units: usize) -> Result<Self, String> {
        if !(1..=4).contains(&arithmetic_units) {
            return Err(String::from("Choose between 1 and 4 arithmetic units"));
        }
        if source.len() > 32_768 {
            return Err(String::from("Program exceeds 32 KB"));
        }
        let mut core = Processor::new();
        let mut factory = Factory::new();
        for _ in 0..arithmetic_units {
            core.add_path(factory.new_unit(Function::Arithmetic))?;
        }
        core.add_mem_path(factory.new_mem_unit(MemFunction::MemoryAccess))?;
        let mut program = Vec::new();
        for (line_number, line) in source.lines().enumerate() {
            let instruction = line.split("//").next().unwrap_or("").trim();
            if instruction.is_empty() {
                continue;
            }
            let instruction = instruction.to_lowercase();
            core.validate_instruction(&instruction)
                .map_err(|error| format!("Line {}: {}", line_number + 1, error))?;
            program.push(instruction);
        }
        if program.is_empty() || program.len() > 128 {
            return Err(String::from("Use between 1 and 128 instructions"));
        }
        Ok(Self {
            machine: Machine::new(core, program, 256),
            cycle: 0,
            failed: None,
        })
    }

    pub fn step(&mut self) -> Result<(), String> {
        if let Some(error) = &self.failed {
            return Err(error.clone());
        }
        if self.snapshot().done {
            return Ok(());
        }
        let result = if self.cycle >= 4096 {
            Err(String::from(
                "Cycle limit reached (4096); reset to start again",
            ))
        } else {
            self.machine.step()
        };
        match result {
            Ok(()) => {
                self.cycle += 1;
                Ok(())
            }
            Err(error) => {
                self.failed = Some(error.clone());
                Err(error)
            }
        }
    }

    pub fn snapshot(&self) -> MachineSnapshot {
        self.machine.snapshot(self.cycle)
    }
}

#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
pub struct WebMachine {
    simulation: Simulation,
}

#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
impl WebMachine {
    #[wasm_bindgen(constructor)]
    pub fn new(source: &str, arithmetic_units: usize) -> Result<WebMachine, JsValue> {
        Simulation::new(source, arithmetic_units)
            .map(|simulation| Self { simulation })
            .map_err(|e| JsValue::from_str(&e))
    }
    pub fn step(&mut self) -> Result<(), JsValue> {
        self.simulation.step().map_err(|e| JsValue::from_str(&e))
    }
    pub fn snapshot(&self) -> Result<String, JsValue> {
        serde_json::to_string(&self.simulation.snapshot())
            .map_err(|e| JsValue::from_str(&e.to_string()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn finish(source: &str) -> MachineSnapshot {
        let mut simulation = Simulation::new(source, 2).unwrap();
        for _ in 0..500 {
            if simulation.snapshot().done {
                return simulation.snapshot();
            }
            simulation.step().unwrap();
        }
        panic!("Simulation did not finish");
    }

    #[test]
    fn browser_program_runs_and_flushes_dependencies() {
        let snapshot = finish("ADDI R1, R0, #7 // comment\naddi R2, R1, #5\nadd R3, R1, R2");
        assert_eq!(snapshot.processor.registers[3].value, Some(19));
        assert!(snapshot.processor.units.iter().all(|unit| !unit.busy));
    }

    #[test]
    fn browser_program_round_trips_memory() {
        let snapshot = finish("addi R1, R0, #42\nsw R1, R0, #16\nlw R2, R0, #16");
        assert_eq!(snapshot.processor.registers[2].value, Some(42));
        assert_eq!(&snapshot.memory[16..20], &[0, 0, 0, 42]);
    }

    #[test]
    fn invalid_programs_fail_before_execution() {
        for source in [
            "",
            "add R99, R0, R1",
            "add R1, R16, R0",
            "mul R1, R2, R3",
            "addi R1, R0, #-1",
            "lw R1",
            "nop R1",
        ] {
            assert!(Simulation::new(source, 2).is_err(), "{}", source);
        }
        assert!(Simulation::new("nop", 0).is_err());
        assert!(Simulation::new(&"nop\n".repeat(129), 2).is_err());
    }

    #[test]
    fn invalid_memory_access_returns_error_instead_of_panicking() {
        for address in [255u32, u32::MAX] {
            let mut simulation = Simulation::new(&format!("lw R1, R0, #{}", address), 2).unwrap();
            let error = (0..30).find_map(|_| simulation.step().err());
            assert!(error.is_some());
            assert!(simulation.step().is_err());
        }
    }

    #[test]
    fn arithmetic_wraps_consistently_in_debug_and_release() {
        let snapshot = finish("addi R1, R0, #4294967295\naddi R2, R1, #1");
        assert_eq!(snapshot.processor.registers[2].value, Some(0));
    }

    #[test]
    fn snapshots_serialize_and_replay_deterministically() {
        let source = "addi R1, R0, #7\naddi R2, R0, #9\nadd R3, R1, R2";
        let run = || {
            let mut simulation = Simulation::new(source, 2).unwrap();
            let mut snapshots = Vec::new();
            while !simulation.snapshot().done {
                simulation.step().unwrap();
                snapshots.push(serde_json::to_string(&simulation.snapshot()).unwrap());
            }
            snapshots
        };
        assert_eq!(run(), run());
    }
}
