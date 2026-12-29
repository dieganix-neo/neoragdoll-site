// neoragdoll.co.uk/fly/CODE, the invite link to a friend's cockpit in the Flight Simulator
export const onRequestGet = ({ request, params }) => new Response(null, { status: 302, headers: { location: `${new URL(request.url).origin}/tools/flight-simulator?crew=${String(params.code).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5)}`, 'cache-control': 'no-store' } });
