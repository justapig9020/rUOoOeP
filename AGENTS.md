# Repository Guidelines

## Project Structure & Module Organization

ruOoOep is a Rust 2018 Tomasulo processor emulator; its Cargo package is `advanced_pipeline`.

- `src/main.rs`: executable setup, sample assembly program, and interactive cycle stepping.
- `src/core/`: instruction decoding, processor scheduling, registers, execution interfaces, and result bus.
- `src/functional_units/`: arithmetic and memory execution units, reservation stations, and unit factory.
- `src/memory_bus/`: DRAM and memory-access latency simulation.
- `src/virtual_machine/`: coordinates processor and memory cycles; includes whole-machine tests.
- `src/util/`: queue and byte-conversion helpers; `src/display.rs` renders terminal tables.
- `src/lib.rs`, `src/web.rs`, `src/snapshot.rs`: shared core, validated browser adapter, and serializable state.
- `web/`: static HTML/CSS/JavaScript frontend and WASM integration tests.
- `scripts/`: static build and preview; `.github/workflows/pages.yml`: GitHub Pages deployment.

Rust tests live alongside implementation code. Keep generated `target/`, `web/pkg/`, and `dist/` output out of commits.

## Build, Test, and Development Commands

Run commands from the repository root with current stable Rust and Node.js 22+. Install the `wasm32-unknown-unknown` target and wasm-pack 0.14.0 for web builds.

- `cargo build` / `cargo run`: compile or run the terminal example; Enter advances cycles.
- `cargo test --locked`: run native tests and documentation examples.
- `cargo fmt -- --check`: check formatting; `cargo fmt` applies it.
- `cargo clippy --all-targets`: inspect diagnostics.
- `npm run build`: compile WASM and assemble `dist/`; no npm installation required.
- `npm run dev`: serve the built site at `http://127.0.0.1:4173`.
- `npm test`: verify built WASM and demo results with Node's test runner.

## Coding Style & Naming Conventions

Use four-space indentation and rustfmt. Name modules, functions, and variables in `snake_case`, types and traits in `UpperCamelCase`, and constants in `SCREAMING_SNAKE_CASE`. Follow existing `Result<_, String>` and `///` patterns. Avoid unrelated renaming or formatting. New execution units should implement interfaces in `src/core/execution_path.rs` and register through `src/functional_units/factory.rs`.

## Testing Guidelines

Use Rust's `#[test]` harness inside adjacent `#[cfg(test)]` modules. Choose descriptive names such as `insert_and_pop`. Test changed instruction dependencies, register results, and memory contents. Flush pending cycles before checking final state. Web regression tests live in `web/tests/*.test.mjs`; rebuild before running them. Check desktop/mobile layouts and controls for UI changes. No coverage threshold is configured.

## Commit & Pull Request Guidelines

History uses short, imperative subjects such as `Improve argument access for arithmetic unit`; follow that style. Keep each commit focused. Pull requests should explain the behavior change, link relevant issues, and report commands run and results. Include terminal output or screenshots when changing the display.
