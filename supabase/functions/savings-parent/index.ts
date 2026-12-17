import { createSavingsParentGatewayHandler, createSavingsParentTestHandler } from './handler.mjs';

const base = {
  url: Deno.env.get('SUPABASE_URL'),
  serviceKey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
};
const gateway = Deno.env.get('SAVINGS_PARENT_GATEWAY_ENABLED') === 'true';
Deno.serve(gateway ? createSavingsParentGatewayHandler({
  ...base,
  gatewayKey: Deno.env.get('SAVINGS_PARENT_GATEWAY_KEY'),
  publicOrigin: Deno.env.get('PORTAL_PUBLIC_ORIGIN') || '',
  gasUrl: Deno.env.get('SAVINGS_PARENT_GAS_URL'),
  secret: Deno.env.get('SAVINGS_PARENT_GAS_HMAC_SECRET')
}) : createSavingsParentTestHandler({
  ...base,
  testKey: Deno.env.get('SAVINGS_PARENT_TEST_KEY'),
  gasUrl: Deno.env.get('SAVINGS_PARENT_TEST_GAS_URL'),
  secret: Deno.env.get('SAVINGS_PARENT_TEST_GAS_HMAC_SECRET')
}));
