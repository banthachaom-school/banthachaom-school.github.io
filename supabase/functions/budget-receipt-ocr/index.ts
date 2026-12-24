// Supabase Edge Function: budget-receipt-ocr
// Authenticates signed-in school staff via Supabase JWT and calls Gemini 2.5 Flash
// with Structured Output to parse Thai receipts, tax invoices, quotations, and handwritten cash bills.

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json; charset=utf-8',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });

const ALLOWED_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const MAX_B64_LEN = Math.ceil(10 * 1024 * 1024 * 4 / 3) + 8;

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    vendor_name: { type: 'STRING', description: 'ชื่อร้านค้าหรือผู้ขาย/ผู้รับจ้าง' },
    vendor_tax_id: { type: 'STRING', description: 'เลขประจำตัวผู้เสียภาษี 13 หลัก (ตัวเลขล้วน หรือว่างถ้าไม่พบ)' },
    receipt_date: { type: 'STRING', description: 'วันที่ในใบเสร็จ รูปแบบ ค.ศ. YYYY-MM-DD (ถ้าเป็น พ.ศ. ให้ลบ 543)' },
    receipt_book: { type: 'STRING', description: 'เล่มที่ใบเสร็จ (ถ้ามี)' },
    receipt_no: { type: 'STRING', description: 'เลขที่ใบเสร็จ/บิล/ใบกำกับภาษี (ถ้ามี)' },
    has_vat: { type: 'BOOLEAN', description: 'true หากมีภาษีมูลค่าเพิ่ม VAT 7%' },
    vat_mode: { type: 'STRING', enum: ['inclusive', 'exclusive'], description: 'inclusive ถ้าราคาต่อหน่วยรวม VAT แล้ว, exclusive ถ้าบวก VAT 7% เพิ่มท้ายบิล' },
    total_amount: { type: 'NUMBER', description: 'ยอดรวมสุทธิทั้งสิ้นที่ต้องชำระ (บาท)' },
    discount_amount: { type: 'NUMBER', description: 'ส่วนลดท้ายบิล (บาท, 0 ถ้าไม่มี)' },
    suggested_title: { type: 'STRING', description: 'สรุปชื่อรายการจัดซื้อ/จัดจ้างภาษาไทยสั้นๆ สำหรับตั้งเรื่องพัสดุ' },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          description: { type: 'STRING', description: 'ชื่อสินค้า/รายการวัสดุ/รายการจ้าง' },
          quantity: { type: 'NUMBER', description: 'จำนวน' },
          unit: { type: 'STRING', description: 'หน่วยนับภาษาไทย เช่น ชิ้น, อัน, รีม, กล่อง, ชุด, ขวด, งาน' },
          unit_price: { type: 'NUMBER', description: 'ราคาต่อหน่วย (บาท)' },
          amount: { type: 'NUMBER', description: 'จำนวนเงินรวมของรายการนี้ (บาท)' },
        },
        required: ['description', 'quantity', 'unit', 'unit_price', 'amount'],
      },
    },
  },
  required: ['vendor_name', 'has_vat', 'vat_mode', 'total_amount', 'items'],
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ ok: false, error: 'Method not allowed' }, 405);

  try {
    const authHeader = req.headers.get('Authorization') || '';
    if (!authHeader.startsWith('Bearer ')) {
      return json({ ok: false, error: 'กรุณาเข้าสู่ระบบบัญชีโรงเรียนก่อนใช้งานสแกนใบเสร็จ' }, 401);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      method: 'GET',
      headers: { apikey: supabaseAnonKey, Authorization: authHeader },
    });
    if (!userRes.ok) {
      return json({ ok: false, error: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบบัญชีโรงเรียนใหม่' }, 401);
    }

    // Trim secret in case CLI/paste added trailing whitespace or newline.
    const geminiKey = (Deno.env.get('GEMINI_API_KEY') || '').trim();
    if (!geminiKey) {
      return json({
        ok: false,
        error: 'ยังไม่ได้ตั้งค่า GEMINI_API_KEY ใน Supabase Edge Function Secrets (กรุณาเพิ่ม GEMINI_API_KEY ใน Supabase Dashboard)',
      }, 503);
    }

    const body = await req.json().catch(() => ({}));
    const fileBase64 = String(body.fileBase64 || '').trim();
    const mimeType = String(body.mimeType || '').toLowerCase().trim();
    if (!fileBase64 || fileBase64.length > MAX_B64_LEN) {
      return json({ ok: false, error: 'ไฟล์ไม่ถูกต้องหรือมีขนาดใหญ่เกินกำหนด' }, 400);
    }
    if (!ALLOWED_MIMES.has(mimeType)) {
      return json({ ok: false, error: 'รองรับเฉพาะไฟล์รูปภาพ (JPG/PNG/WEBP) และ PDF เท่านั้น' }, 400);
    }

    const prompt =
      'คุณคือเจ้าหน้าที่พัสดุโรงเรียนรัฐบาลไทย อ่านใบเสร็จรับเงิน ใบกำกับภาษี ใบเสนอราคา หรือบิลเงินสดเขียนมือในภาพ/ไฟล์นี้ ' +
      'แล้วสกัดข้อมูลเป็น JSON ตาม schema ที่กำหนดอย่างแม่นยำ ' +
      'หากวันที่เป็น พ.ศ. (เช่น 2569 หรือ 69) ให้แปลงเป็น ค.ศ. รูปแบบ YYYY-MM-DD ' +
      'ห้ามเดาหรือสร้างรายการที่ไม่มีในใบเสร็จ หากไม่พบช่องใดให้ใส่ค่าว่างหรือ 0';

    const geminiUrl =
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 35000);
    let gemRes: Response;
    try {
      gemRes = await fetch(geminiUrl, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': geminiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { text: prompt },
                { inlineData: { mimeType, data: fileBase64 } },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json',
            responseSchema: RESPONSE_SCHEMA,
          },
        }),
      });
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') {
        return json({ ok: false, error: 'AI ใช้เวลาอ่านใบเสร็จนานเกินกำหนด กรุณาลองใหม่' }, 504);
      }
      throw e;
    } finally {
      clearTimeout(timer);
    }

    const gemData = await gemRes.json().catch(() => ({}));
    if (!gemRes.ok) {
      const msg = gemData?.error?.message || `Gemini API error (${gemRes.status})`;
      return json({ ok: false, error: 'AI อ่านใบเสร็จไม่สำเร็จ: ' + msg }, 502);
    }

    const rawText = gemData?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    if (!rawText) {
      return json({ ok: false, error: 'AI ไม่พบข้อความในภาพนี้ กรุณาถ่ายรูปให้ชัดและสว่างขึ้น' }, 422);
    }

    const parsed = JSON.parse(rawText);
    return json({ ok: true, receipt: parsed }, 200);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดภายใน';
    return json({ ok: false, error: msg }, 500);
  }
});
