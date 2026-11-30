export async function POST() {
  return Response.json({ error: "Live AI mode is not enabled yet" }, { status: 503 });
}
