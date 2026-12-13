# Pinned Field Station 32 toolchain

The linker script, C startup assembly, register header, and cartridge packer come from Field Station 32 commit `fd9a60f858f6ff98bdc0153b1f4ad9a6273982c6`. The vendored packer retains ELF and MIPS I validation, with the upstream self-test runner omitted. The Theseus build temporarily adjusts the linker script to reserve RAM for the development-link mailbox and Relief map.

Build with Python 3 and Zig 0.13.0 from the Theseus checkout.

```sh
python machine/n32/build.py
node machine/n32/test-runtime.cjs
```

Pass `--zig` to specify a Zig executable or `--sdk` to select the `machine` directory of a separate production Field Station 32 checkout.
