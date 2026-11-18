"""Model manifest (spec §8.3). Mirrors packages/shared/src/manifest.ts, which is the source of truth.

Both validators must agree on packages/shared/fixtures/manifest/{valid,invalid}/*.json.
"""

from __future__ import annotations

import re
import unicodedata
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator

BUILD_VOLUME_MM = 256.0
MAX_AMS_SLOTS = 4

Identifier = Annotated[str, Field(pattern=r"^[a-z][a-z0-9_]{0,39}$")]
Label = Annotated[str, Field(min_length=1, max_length=60)]
GENERATOR = re.compile(r"^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$")

Charset = Literal["letters_es_spaces", "letters_es", "alnum_es_spaces", "printable"]
CHARSETS: dict[str, tuple[re.Pattern[str], str]] = {
    "letters_es_spaces": (
        re.compile(r"^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ ]+$"),
        "letras (incluidas acentos y ñ) y espacios",
    ),
    "letters_es": (
        re.compile(r"^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+$"),
        "letras (incluidas acentos y ñ), sin espacios",
    ),
    "alnum_es_spaces": (
        re.compile(r"^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9 .,'&-]+$"),
        "letras, números, espacios y los signos . , ' & -",
    ),
    "printable": (re.compile(r"^.+$", re.S), "cualquier carácter visible"),
}

OperationName = Literal[
    "set_params",
    "set_text",
    "set_part_filament",
    "set_color_layers",
    "scale",
    "rotate",
    "place_on_face",
    "add_text",
    "add_hole",
    "repair",
    "split_by_color",
]
OPERATIONS_BY_KIND: dict[str, tuple[str, ...]] = {
    "parametric": (
        "set_params",
        "set_text",
        "set_part_filament",
        "scale",
        "rotate",
        "place_on_face",
    ),
    "mesh": (
        "set_text",
        "set_part_filament",
        "set_color_layers",
        "scale",
        "rotate",
        "place_on_face",
        "add_text",
        "add_hole",
        "repair",
        "split_by_color",
    ),
}


def _printable(value: str) -> bool:
    return all(unicodedata.category(ch) not in ("Cc", "Cf") for ch in value)


def charset_ok(value: str, charset: str) -> bool:
    if charset == "printable":
        return bool(value) and _printable(value)
    return bool(CHARSETS[charset][0].match(value))


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


def _trimmed(value: str | None, max_len: int, field: str) -> None:
    if value is not None and not (1 <= len(value.strip()) <= max_len):
        raise ValueError(f"{field} debe tener entre 1 y {max_len} caracteres")


class ParamBase(Strict):
    label: str | None = None
    help: str | None = None
    customer_editable: bool = False

    @model_validator(mode="after")
    def _texts(self) -> ParamBase:
        _trimmed(self.label, 60, "label")
        if self.help is not None and len(self.help.strip()) > 200:
            raise ValueError("help debe tener a lo más 200 caracteres")
        return self


class StringParam(ParamBase):
    type: Literal["string"]
    min_len: Annotated[int, Field(ge=0, le=200, strict=True)] = 1
    max_len: Annotated[int, Field(ge=1, le=200, strict=True)]
    default: str | None = None
    charset: Charset = "printable"


class EnumParam(ParamBase):
    type: Literal["enum"]
    values: Annotated[
        list[Annotated[str, Field(min_length=1, max_length=80)]], Field(min_length=1, max_length=50)
    ]
    default: str | None = None


class NumberParam(ParamBase):
    type: Literal["number"]
    min: float
    max: float
    step: Annotated[float, Field(gt=0)] | None = None
    default: float | None = None
    unit: Literal["mm", "deg", "pct", "count"] | None = None


class BooleanParam(ParamBase):
    type: Literal["boolean"]
    default: Annotated[bool, Field(strict=True)] | None = None


class ImageParam(ParamBase):
    """Storage path of an image supplied at generation time (litofanía)."""

    type: Literal["image"]

    @property
    def default(self) -> None:
        return None


Param = Annotated[
    StringParam | EnumParam | NumberParam | BooleanParam | ImageParam, Field(discriminator="type")
]


class Part(Strict):
    id: Identifier
    label: str
    default_filament: str | None = None

    @model_validator(mode="after")
    def _texts(self) -> Part:
        _trimmed(self.label, 60, "label")
        _trimmed(self.default_filament, 80, "default_filament")
        return self


class TextZone(Strict):
    id: Identifier
    part: Identifier
    param: Identifier | None = None
    min_letter_height_mm: Annotated[float, Field(gt=0, le=100)]
    max_chars: Annotated[int, Field(gt=0, le=200, strict=True)] | None = None
    font: str | None = None

    @model_validator(mode="after")
    def _texts(self) -> TextZone:
        _trimmed(self.font, 80, "font")
        return self


class ColorLayer(Strict):
    from_z_mm: Annotated[float, Field(ge=0, le=BUILD_VOLUME_MM)]
    filament: str

    @model_validator(mode="after")
    def _texts(self) -> ColorLayer:
        _trimmed(self.filament, 80, "filament")
        return self


class Constraints(Strict):
    max_colors: Annotated[int, Field(ge=1, le=16, strict=True)] = MAX_AMS_SLOTS
    min_wall_mm: Annotated[float, Field(gt=0, le=20)] = 1.2
    min_letter_height_mm: Annotated[float, Field(gt=0, le=100)] | None = None
    fits_build_volume: bool = True
    max_scale: Annotated[float, Field(gt=0, le=10)] | None = None
    min_scale: Annotated[float, Field(gt=0, le=10)] | None = None


class Manifest(Strict):
    model_config = ConfigDict(extra="forbid", strict=True, populate_by_name=True)

    schema_: Literal[1] = Field(alias="schema")
    kind: Literal["parametric", "mesh"]
    generator: str | None = None
    units: Literal["mm"]
    parts: Annotated[list[Part], Field(min_length=1, max_length=32)]
    color_mode: Literal["per_part", "by_height"]
    color_layers: Annotated[list[ColorLayer], Field(max_length=16)] | None = None
    params: dict[Identifier, Param] = Field(default_factory=dict)
    text_zones: Annotated[list[TextZone], Field(max_length=16)] = Field(default_factory=list)
    allowed_operations: list[OperationName] | None = None
    constraints: Constraints = Field(default_factory=Constraints)

    @model_validator(mode="after")
    def _cross_checks(self) -> Manifest:
        issues: list[str] = []
        if self.generator is not None and not GENERATOR.match(self.generator):
            issues.append("el generador va como módulo.función, por ejemplo printlab.adorno_nombre")
        part_ids = [p.id for p in self.parts]
        if len(set(part_ids)) != len(part_ids):
            issues.append("parts repite un id")
        if self.kind == "parametric" and not self.generator:
            issues.append("un manifiesto paramétrico necesita el nombre del generador")
        if self.kind == "mesh" and self.params:
            issues.append("una malla no tiene parámetros de forma")
        layers = self.color_layers or []
        if self.color_mode == "by_height":
            if not layers:
                issues.append("el modo por altura necesita al menos un cambio de color")
            for a, b in zip(layers, layers[1:], strict=False):
                if b.from_z_mm <= a.from_z_mm:
                    issues.append("las alturas de cambio de color van de menor a mayor")
        elif layers:
            issues.append("las capas de color solo aplican con color_mode by_height")
        for key, param in self.params.items():
            if isinstance(param, NumberParam) and param.min > param.max:
                issues.append(f"en «{key}», el mínimo es mayor que el máximo")
            if isinstance(param, StringParam) and param.min_len > param.max_len:
                issues.append(f"en «{key}», min_len es mayor que max_len")
            if not _default_in_range(param):
                issues.append(f"el valor por defecto de «{key}» está fuera de sus límites")
            if (
                isinstance(param, StringParam)
                and param.default
                and not charset_ok(param.default, param.charset)
            ):
                issues.append(f"el valor por defecto de «{key}» usa caracteres fuera de su charset")
        zone_ids: set[str] = set()
        for zone in self.text_zones:
            if zone.id in zone_ids:
                issues.append(f"la zona de texto «{zone.id}» está repetida")
            zone_ids.add(zone.id)
            if zone.part not in part_ids:
                issues.append(f"la zona «{zone.id}» apunta a la parte «{zone.part}», que no existe")
            if self.kind == "parametric":
                param = self.params.get(zone.param or "")
                if not isinstance(param, StringParam):
                    issues.append(f"la zona «{zone.id}» debe apuntar a un parámetro de texto")
        for op in self.allowed_operations or []:
            if op not in OPERATIONS_BY_KIND[self.kind]:
                issues.append(f"la operación {op} no aplica a este tipo de modelo")
        if "set_color_layers" in (self.allowed_operations or []) and self.color_mode != "by_height":
            issues.append("set_color_layers solo aplica con color_mode by_height")
        c = self.constraints
        if c.min_scale is not None and c.max_scale is not None and c.min_scale > c.max_scale:
            issues.append("la escala mínima es mayor que la máxima")
        if issues:
            raise ValueError("; ".join(issues))
        return self

    def to_json(self) -> dict[str, Any]:
        return self.model_dump(by_alias=True, exclude_none=True, mode="json")

    def part_ids(self) -> list[str]:
        return [p.id for p in self.parts]

    def zone(self, zone_id: str) -> TextZone:
        for zone in self.text_zones:
            if zone.id == zone_id:
                return zone
        valid = ", ".join(z.id for z in self.text_zones) or "ninguna"
        raise ParamError(f"La zona de texto «{zone_id}» no existe. Zonas disponibles: {valid}.")

    def operations(self) -> tuple[str, ...]:
        if self.allowed_operations is not None:
            return tuple(self.allowed_operations)
        return OPERATIONS_BY_KIND[self.kind]

    def allows(self, op: str) -> bool:
        return op in self.operations()

    def defaults(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        for key, param in self.params.items():
            if param.default is not None:
                out[key] = param.default
            elif isinstance(param, EnumParam):
                out[key] = param.values[0]
            elif isinstance(param, NumberParam):
                out[key] = param.min
            elif isinstance(param, BooleanParam):
                out[key] = False
        return out


def _default_in_range(param: Param) -> bool:
    d = param.default
    if d is None:
        return True
    if isinstance(param, NumberParam):
        return param.min <= d <= param.max
    if isinstance(param, StringParam):
        return param.min_len <= len(d) <= param.max_len
    if isinstance(param, EnumParam):
        return d in param.values
    return True


class ParamError(ValueError):
    """A user-facing validation error, already written in Spanish."""


def parse_manifest(data: Any) -> Manifest:
    return Manifest.model_validate(data)


def is_valid_manifest(data: Any) -> bool:
    try:
        parse_manifest(data)
    except ValidationError:
        return False
    return True


def check_text(value: str, param: StringParam, label: str, max_chars: int | None = None) -> str:
    value = unicodedata.normalize("NFC", value)
    limit = min(param.max_len, max_chars) if max_chars else param.max_len
    if len(value) < param.min_len:
        raise ParamError(f"{label} debe tener al menos {param.min_len} caracteres.")
    if len(value) > limit:
        raise ParamError(
            f"{label} tiene {len(value)} caracteres; el máximo para este modelo es {limit}."
        )
    if value and not charset_ok(value, param.charset):
        raise ParamError(f"{label} solo acepta {CHARSETS[param.charset][1]}.")
    return value


def resolve_params(
    manifest: Manifest, values: dict[str, Any], *, customer: bool = False
) -> dict[str, Any]:
    """Merge defaults with values and validate each one. Raises ParamError in Spanish."""
    out = manifest.defaults()
    for key, value in values.items():
        param = manifest.params.get(key)
        if param is None:
            raise ParamError(f"El parámetro «{key}» no existe en este modelo.")
        label = f"«{param.label or key}»"
        if customer and not param.customer_editable:
            raise ParamError(f"El cliente no puede cambiar {label}.")
        if isinstance(param, StringParam):
            if not isinstance(value, str):
                raise ParamError(f"{label} debe ser texto.")
            zone = next((z for z in manifest.text_zones if z.param == key), None)
            out[key] = check_text(value, param, label, zone.max_chars if zone else None)
        elif isinstance(param, NumberParam):
            if isinstance(value, bool) or not isinstance(value, int | float):
                raise ParamError(f"{label} debe ser un número.")
            unit = f" {param.unit}" if param.unit == "mm" else ""
            if value < param.min or value > param.max:
                raise ParamError(
                    f"{label} vale {value:g}{unit}; debe quedar entre "
                    f"{param.min:g} y {param.max:g}{unit}."
                )
            out[key] = float(value)
        elif isinstance(param, EnumParam):
            if value not in param.values:
                raise ParamError(f"{label} debe ser una de: {', '.join(param.values)}.")
            out[key] = value
        elif isinstance(param, BooleanParam):
            if not isinstance(value, bool):
                raise ParamError(f"{label} debe ser sí o no.")
            out[key] = value
        else:
            if value is not None and not isinstance(value, str):
                raise ParamError(f"{label} debe ser la ruta de una imagen en Storage.")
            out[key] = value or None
    return out
