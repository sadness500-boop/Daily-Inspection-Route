// Daily Inspection Route (일일 점검 경로) — 카카오 경로 대리 호출 Edge Function
// 카카오 REST API 키를 공개 저장소·사용자 기기에 두지 않고 Supabase 비밀값(KAKAO_REST_KEY)으로만 보관합니다.
// 로그인한 에스텍 계정만 호출할 수 있습니다.        Designed & Developed by Rat Rae Choi
//
// 요청(POST JSON): { api: 'navi' | 'walk' | 'bicycle' | 'transit', query: { ...카카오 API 쿼리 } }
//   navi    → https://apis-navi.kakaomobility.com/v1/directions   (자동차·승합·대형버스·오토바이 — 거리·시간·통행료)
//   walk    → https://dapi.kakao.com/v2/routing/walk               (도보)
//   bicycle → https://dapi.kakao.com/v2/routing/bicycle            (자전거)
//   transit → https://dapi.kakao.com/v2/routing/publictraffic      (대중교통)
// 응답: 카카오 응답 JSON 그대로
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const URLS: Record<string, string> = {
  navi: 'https://apis-navi.kakaomobility.com/v1/directions',
  walk: 'https://dapi.kakao.com/v2/routing/walk',
  bicycle: 'https://dapi.kakao.com/v2/routing/bicycle',
  transit: 'https://dapi.kakao.com/v2/routing/publictraffic',
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const key = Deno.env.get('KAKAO_REST_KEY');
    if (!key) return json({ error: 'KAKAO_REST_KEY 비밀값이 설정되지 않았습니다' }, 500);
    // 로그인 확인
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return json({ error: '로그인이 필요합니다' }, 401);

    const { api, query } = await req.json();
    const base = URLS[api];
    if (!base) return json({ error: 'api 값이 올바르지 않습니다' }, 400);
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined && v !== null && v !== '') q.set(k, String(v));
    const r = await fetch(`${base}?${q}`, { headers: { Authorization: `KakaoAK ${key}` } });
    const body = await r.text();
    return new Response(body, { status: r.status, headers: { ...CORS, 'Content-Type': 'application/json' } });
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
