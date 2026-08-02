export const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" } });
export const appRedirect = (status: string) => Response.redirect(`${Deno.env.get("APP_URL") || "http://localhost:5173"}/onboarding?orcid=${encodeURIComponent(status)}`, 302);
