export async function api(route, body) {
  const res = await fetch(
    "/api/" + route,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Flipnote": "1" },
          body: JSON.stringify(body),
        }
      : {},
  );
  if (!res.ok) {
    const info = await res.json().catch(() => null);
    throw Object.assign(
      Error(
        info?.error || "The server couldn't complete your request. Try again.",
      ),
      { status: res.status },
    );
  }
  return res.json();
}
