export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return
  const { installClientAddressStamp } = await import("./lib/server/client-address")
  installClientAddressStamp()
}
