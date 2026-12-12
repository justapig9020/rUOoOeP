# ruOoOep

## Introduction

**ruOoOep** is an out-of-order processor emulator written in Rust. It can directly execute assembly code and shows the cycle by cycle result on the TUI. Also, **ruOoOep** provides an interface to easily add new assembly instructions. As a proof of concept, ruOoOep currently supports basic arithmetic and memory access instructions.

## Features

- Implements out-of-order execution based on Tomasulo's algorithm.
- Displays each cycle's execution results through a TUI, including register renaming in the register file, instructions in the reservation station, and instructions currently being executed.
- Provides an interface for easily adding new instructions.
- Runs an interactive visual demo in the browser using the same Rust core via WebAssembly.

## Installation and Usage

### Requirements

- git
- cargo

### Example

1. Clone the repository:
   ```bash
   git clone https://github.com/justapig9020/rUOoOeP
   ```
2. Run the emulator:
   ```bash
   cargo run
   ```

## Interactive Web Demo

The `web/` frontend runs the same Rust processor in the browser through
WebAssembly. It includes three editable assembly examples, play/pause and
single-cycle controls, cycle history, reservation stations, register renaming,
memory inspection, and downloadable JSON snapshots. No backend is required.

The demo is available in [Traditional Chinese](https://justapig9020.github.io/rUOoOeP/)
and [English](https://justapig9020.github.io/rUOoOeP/en/). Use the language link
in the header to switch pages. Each language has a static HTML entry point;
both share the same simulation code and WASM module. Runtime translations live
in `web/i18n.js`, with localized example descriptions in `web/examples.js`.

### Build and preview locally

Install a current stable Rust toolchain, Node.js 22 or newer, and wasm-pack:

```bash
rustup target add wasm32-unknown-unknown
cargo install wasm-pack --version 0.14.0 --locked
npm run build
npm run dev
```

Open `http://127.0.0.1:4173` for Traditional Chinese or
`http://127.0.0.1:4173/en/` for English. The build creates `dist/` with HTML, CSS,
JavaScript, and the compiled WASM module. The frontend has no npm dependencies;
`npm install` is unnecessary. Serve over HTTP rather than opening `index.html`
as a local file. Google Fonts are optional; system fonts work offline.

```bash
cargo test --locked # Native core, validation, and snapshot regression tests
npm test            # Built WASM: all examples with 1, 2, and 4 ALUs
```

Run `npm run build` before `npm test` and after changing Rust or frontend files.
Generated `web/pkg/` and `dist/` files are ignored and rebuilt from source.

### Deploy to GitHub Pages

1. Push these source files to the repository's `main` branch.
2. In **Settings → Pages → Build and deployment**, set **Source** to
   **GitHub Actions**.
3. Run **Actions → Build and deploy demo → Run workflow**, or push another commit
   to `main`. The workflow tests the core, builds WASM, tests the examples, and
   deploys `dist/`. Pull requests run build/tests without deployment.
4. Open the URL shown by the deployment. For this repository, the expected URL
   is `https://justapig9020.github.io/rUOoOeP/`.

All local asset paths are relative, so the site works under a repository
subpath or a custom domain. The build output can also be served by another
static host. See [GitHub's custom workflow documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

### Simulation behavior

- Supported instructions: `add`, `addi`, `lw`, `sw`, `nop`; `//` starts a comment.
- 16 registers, 256 bytes of RAM, and 1–4 configurable arithmetic units.
- Values are unsigned 32-bit integers; addition wraps. Memory words use
  big-endian order. R0 is an ordinary register in this emulator, initially zero.
- Programs are limited to 128 instructions and 4096 cycles per run. Invalid
  operands and out-of-bounds memory accesses show an error without crashing the page.
- History displays retained snapshots; playing from an earlier cycle replays
  them before continuing execution. Changing the program or ALU count resets the run.
- This is a Tomasulo proof of concept. Branches and a reorder buffer are not
  implemented; issued instructions are not presented as retired instructions.

## Technical Details

This project was presented at COSCUP 2022. For more detailed information, please refer to: [COSCUP 2022 Presentation](https://coscup.org/2022/zh-TW/session/LWCM3T) (Chinese).

## Contribution Guidelines

Contributions to branch instructions, additional execution units, and the web
visualization are welcome. See [AGENTS.md](AGENTS.md) for repository conventions
and validation commands. Feel free to open an issue or submit a pull request.

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
