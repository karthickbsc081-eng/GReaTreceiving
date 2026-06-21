// ============================================================================
// INVOICE FIELD EXTRACTION
// ----------------------------------------------------------------------------
// Sends a captured/uploaded invoice image to Claude's vision API and asks it
// to extract supplier name, invoice number, date, and total amount.
//
// NOTE FOR YOUR OWN BACKEND: this calls the Anthropic API directly from the
// browser, which only works in this preview environment. In production you
// should proxy this through your own server and keep your API key server-side.
// ============================================================================

export async function extractInvoiceFields(fileDataUrl) {
  const imageMatch = fileDataUrl.match(/^data:(image\/[a-zA-Z]+);base64,(.+)$/);
  const pdfMatch = fileDataUrl.match(/^data:(application\/pdf);base64,(.+)$/);
  const match = imageMatch || pdfMatch;
  if (!match) throw new Error('Invalid file data.');
  const mediaType = match[1];
  const base64Data = match[2];
  const isPdf = !!pdfMatch;

  const fileBlock = isPdf
    ? { type: 'document', source: { type: 'base64', media_type: mediaType, data: base64Data } }
    : { type: 'image', source: { type: 'base64', media_type: mediaType, data: base64Data } };

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: 1000,
      messages: [
        {
          role: 'user',
          content: [
            fileBlock,
            {
              type: 'text',
              text:
                'Look at this invoice/bill. Extract these four fields and respond with ONLY a raw JSON object, no markdown fences, no preamble: ' +
                '{"supplierName": string, "invoiceNo": string, "invoiceDate": "YYYY-MM-DD", "totalAmount": number}. ' +
                'If a field is not clearly visible, use an empty string for text fields or 0 for totalAmount. ' +
                'For invoiceDate, convert whatever date format is on the invoice into YYYY-MM-DD. ' +
                'For totalAmount, return just the numeric grand total, no currency symbols or commas.',
            },
          ],
        },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error('Could not reach the extraction service.');
  }

  const data = await response.json();
  const textBlock = (data.content || []).find(b => b.type === 'text');
  if (!textBlock) throw new Error('No response from extraction service.');

  let cleaned = textBlock.text.trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();

  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error('Could not read the extracted fields. Please enter them manually.');
  }

  return {
    supplierName: parsed.supplierName || '',
    invoiceNo: parsed.invoiceNo || '',
    invoiceDate: parsed.invoiceDate || '',
    totalAmount: typeof parsed.totalAmount === 'number' ? parsed.totalAmount : (parseFloat(parsed.totalAmount) || 0),
  };
}
