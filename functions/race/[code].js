// neoragdoll.co.uk/race/CODE, the invite link of an online room in NEO Racing
export const onRequestGet = ({ request, params }) => new Response(null, { status: 302, headers: { location: `${new URL(request.url).origin}/tools/racing?room=${String(params.code).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5)}`, 'cache-control': 'no-store' } });
