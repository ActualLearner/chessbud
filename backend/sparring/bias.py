from typing import Any, cast


def blend_bias(
    current: dict[str, Any], pending: dict[str, Any], factor: float
) -> dict[str, Any]:
    """Blend current director bias into pending director bias by blend factor in [0.0, 1.0]."""
    clamped_factor = min(1.0, max(0.0, float(factor)))
    if clamped_factor <= 0.0:
        return dict(current)
    if clamped_factor >= 1.0:
        return dict(pending)

    result: dict[str, Any] = dict(current)

    for key, pend_val in pending.items():
        if key not in current:
            if clamped_factor >= 0.5:
                result[key] = pend_val
            continue

        curr_val: object = current[key]

        # Numerical fields (excluding booleans)
        if (
            isinstance(curr_val, (int, float))
            and isinstance(pend_val, (int, float))
            and not isinstance(curr_val, bool)
            and not isinstance(pend_val, bool)
        ):
            blended = float(curr_val) + (float(pend_val) - float(curr_val)) * clamped_factor
            if isinstance(curr_val, int) and isinstance(pend_val, int):
                result[key] = int(round(blended))
            else:
                result[key] = round(blended, 4)

        # List fields: gradually include items from pending at blend_factor >= 0.5
        elif isinstance(curr_val, list) and isinstance(pend_val, list):
            curr_list = cast(list[object], curr_val)
            pend_list = cast(list[object], pend_val)
            if clamped_factor >= 0.5:
                merged: list[object] = []
                seen: set[str] = set()
                for it in curr_list + pend_list:
                    repr_it = str(it)
                    if repr_it not in seen:
                        seen.add(repr_it)
                        merged.append(it)
                result[key] = merged
            else:
                result[key] = list(curr_list)

        # Nested dictionary fields
        elif isinstance(curr_val, dict) and isinstance(pend_val, dict):
            curr_dict = cast(dict[str, Any], curr_val)
            pend_dict = cast(dict[str, Any], pend_val)
            result[key] = blend_bias(curr_dict, pend_dict, clamped_factor)

        # Other fields (strings, booleans, etc.): switch to pending at factor >= 0.5
        else:
            result[key] = pend_val if clamped_factor >= 0.5 else curr_val

    return result
