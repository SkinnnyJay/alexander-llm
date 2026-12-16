import type * as React from "react"

/** A `<button>` that never submits a surrounding form. */
export function PlainButton(props: Omit<React.ComponentProps<"button">, "type">) {
  return <button type="button" {...props} />
}
