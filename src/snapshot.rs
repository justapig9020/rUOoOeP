//! Read-only, serializable views shared by the browser and native tests.
use serde::Serialize;

#[derive(Serialize)]
pub struct RegisterSnapshot {
    pub name: String,
    pub value: Option<u32>,
    pub tag: Option<String>,
}

#[derive(Serialize)]
pub struct SlotSnapshot {
    pub tag: String,
    pub state: &'static str,
    pub instruction: String,
    pub operands: Vec<String>,
}

#[derive(Serialize)]
pub struct UnitSnapshot {
    pub name: String,
    pub kind: String,
    pub busy: bool,
    pub slots: Vec<SlotSnapshot>,
    pub activity: Option<String>,
}

#[derive(Serialize)]
pub struct ProcessorSnapshot {
    pub pc: usize,
    pub registers: Vec<RegisterSnapshot>,
    pub units: Vec<UnitSnapshot>,
    pub bus: Option<String>,
    pub memory_queue: Vec<String>,
}

#[derive(Serialize)]
pub struct MachineSnapshot {
    pub cycle: usize,
    pub program: Vec<String>,
    pub done: bool,
    pub processor: ProcessorSnapshot,
    pub memory: Vec<u8>,
    pub memory_activity: Option<String>,
}
