#!/usr/bin/env python3
"""Dynamically quantize an exported ToNotes ONNX technique model to uint8.

Usage:
  python3 technique/scripts/quantize_onnx.py \
      --in-dir technique/models/phase1_ast_focal \
      --out-dir technique/models/phase1_ast_focal_int8
"""

from __future__ import annotations

import argparse
import json
import shutil
import sys
from pathlib import Path


def require_onnxruntime_quant():
    """Import onnxruntime dynamic quantization helpers or exit with install instructions."""
    try:
        from onnxruntime.quantization import QuantType, quantize_dynamic
        return quantize_dynamic, QuantType
    except ImportError as exc:
        raise SystemExit(
            f"Missing onnxruntime quantization dependency ({exc}). Install requirements first:\n"
            "  pip install -r technique/requirements.txt"
        ) from exc


def resolve_input_paths(input_path: Path) -> tuple[Path, Path]:
    """Resolve (in_dir, model_onnx_path) from a bundle directory or .onnx file path."""
    if input_path.is_dir():
        in_dir = input_path
        model_in = in_dir / "model.onnx"
    else:
        model_in = input_path
        in_dir = input_path.parent
    if not model_in.is_file():
        raise SystemExit(f"Input ONNX model not found: {model_in}")
    return in_dir, model_in


def quantize_bundle(input_path: Path, out_dir: Path) -> Path:
    """Quantize model.onnx to QUInt8 in out_dir, copying eval_report.md and updating metadata.json."""
    quantize_dynamic, QuantType = require_onnxruntime_quant()
    in_dir, model_in = resolve_input_paths(input_path)

    out_dir.mkdir(parents=True, exist_ok=True)
    model_out = out_dir / "model.onnx"
    if model_in.resolve() == model_out.resolve():
        raise SystemExit("Output directory must differ from input directory to avoid overwriting model.onnx in place.")

    quantize_dynamic(
        str(model_in),
        str(model_out),
        weight_type=QuantType.QUInt8,
    )

    meta_in = in_dir / "metadata.json"
    if meta_in.is_file():
        metadata = json.loads(meta_in.read_text(encoding="utf-8"))
        metadata["quantized"] = "uint8"
        (out_dir / "metadata.json").write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")

    report_in = in_dir / "eval_report.md"
    report_out = out_dir / "eval_report.md"
    if report_in.is_file() and report_in.resolve() != report_out.resolve():
        shutil.copy2(report_in, report_out)

    in_mb = model_in.stat().st_size / (1024 * 1024)
    out_mb = model_out.stat().st_size / (1024 * 1024)
    ratio = (in_mb / out_mb) if out_mb > 0 else 0.0
    print(f"Quantized {model_in} -> {model_out}")
    print(f"Size: {in_mb:.2f} MB -> {out_mb:.2f} MB (compression ratio: {ratio:.2f}x)")
    return model_out


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Dynamic uint8 quantization for ToNotes ONNX technique models.")
    parser.add_argument(
        "--in-dir",
        "--model",
        dest="input_path",
        type=Path,
        required=True,
        help="Input model bundle directory (containing model.onnx) or path to model.onnx.",
    )
    parser.add_argument(
        "--out-dir",
        type=Path,
        required=True,
        help="Output directory for quantized model.onnx and updated metadata.json.",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    quantize_bundle(args.input_path, args.out_dir)
    return 0


if __name__ == "__main__":
    sys.exit(main())
