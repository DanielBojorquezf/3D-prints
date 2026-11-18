"""One module per job type (spec §10). HANDLERS maps the job_type enum to its handler."""

from __future__ import annotations

from ..loop import Handler
from . import (
    analyze_mesh,
    apply_edit,
    generate_parametric,
    image_to_3d,
    order_finalize,
    render,
    slice,
)

HANDLERS: dict[str, Handler] = {
    "analyze_mesh": analyze_mesh.run,
    "generate_parametric": generate_parametric.run,
    "apply_edit": apply_edit.run,
    "slice": slice.run,
    "render": render.run,
    "order_finalize": order_finalize.run,
    "image_to_3d": image_to_3d.run,
}
