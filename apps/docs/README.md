# Order step inputs

This guide describes the order workflow inputs accepted by the API. Requests use JSON and UUIDs returned by earlier requests. The examples use `{{baseUrl}}` and `{{orderId}}` Postman variables.

For a ready-to-import collection and local environment, see [the Postman collection](./postman/workshop-api.postman_collection.json) and [the Postman environment](./postman/workshop-api-local.postman_environment.json). Set the environment's username and password, then run **Login** to populate the bearer token.

## Offline order materials sheet

Print the [order materials sheet v3](./order_sheet_v3.html) on A4 at 100% scale with no margins. Disable browser headers and footers, keep all four black corner markers on the page, and mark boxes with a dark pen. The mobile scanner is calibrated for v3; older sheets may not scan correctly.

On the **موديل جديد** screen, tap **مسح ورقة مواد الطلب** and photograph or select the completed sheet before creating the model. Reading is performed locally on the device. Review detected and uncertain marks, correct selections, and enter quantities; then return to the model form and create it. The reviewed choices are then available in prefilled fabric or accessory forms. Scanning does not save material data; each form must still be reviewed and saved.

During development, scan-flow diagnostics are printed to the VS Code/Metro console with the `[sheet-scan]` prefix. Logs include scan stages, timings, result counts, and prefill/save outcomes; they do not include the image or its file URI.

The mobile scanner uses a native OpenCV module on iOS and Android. Rebuild the development app after installing or changing native dependencies (`pnpm --filter mobile android` or `pnpm --filter mobile ios`); Expo Go does not include this module. Web scanning uses the browser image decoder.

Regenerate the printable sheet after changing its layout:

```powershell
pnpm --filter api exec tsx ../../apps/docs/generate-order-sheet.ts
```

For the blank, handwritten fabric and accessory sheet, download the [ready-to-print PDF](./fabric-accessories-form.pdf), or open [the printable form](./fabric-accessories-form.html) in a browser and choose **تصدير PDF / طباعة**, then select **Save as PDF**. The blank template has space for eight fabric entries and eight accessory entries.

## Read a handwritten form with Gemini

Set `GEMINI_API_KEY` in the API's local `apps/api/.env` file. The key is optional for starting the API, but required for this endpoint. Keep it on the backend; do not put it in the mobile app, Postman environment, or source control. The repository ignores `.env` files. If a key has been shared or exposed, revoke it and use a replacement.

```http
POST {{baseUrl}}/forms/fabric-accessories/read
Content-Type: multipart/form-data
```

Attach the photo in the multipart field named `file`. Accepted formats are JPEG, PNG, and WebP; maximum upload size is 10 MB. The endpoint keeps the image in memory and forwards it to Google Gemini for extraction; it does not save the image to the application's attachment storage. Authentication is required, and this endpoint is limited to five requests per minute per client.

The response contains the header fields and up to eight non-empty rows for each table. Empty or unreadable fields are returned as `null`; quantities are returned as written text.

```json
{
  "orderNumber": null,
  "orderName": null,
  "date": null,
  "writerName": null,
  "fabrics": [
    {
      "name": "قطن",
      "color": "أبيض",
      "size": "M",
      "quantity": "10",
      "unit": "متر",
      "note": null
    }
  ],
  "accessories": []
}
```

## Create an order

Create the customer first, then use its ID:

```http
POST {{baseUrl}}/orders
```

```json
{
  "customerId": "{{customerId}}",
  "title": "قميص أبيض صيفي",
  "season": "صيف 2026",
  "note": "حسب العينة المعتمدة",
  "pieceCount": 80
}
```

`customerId` is required. `sourceOrderId`, `repeatNote`, `title`, `season`, `note`, `attachmentIds`, and `pieceCount` are optional. `pieceCount` must be a non-negative integer.

New orders start with these ten steps, in order:

1. `PATTERN` — الباترون
2. `SAMPLE` — العينة
3. `ACCESSORIES` — الإكسسوارات
4. `CLOTH` — القماش
5. `CUTTING` — القص
6. `WORKSHOP` — المشغل
7. `IRONING` — الكوي
8. `ACCESSORY_FITTING` — تركيب الإكسسوارات
9. `FINAL_CHECK` — الفحص النهائي
10. `DELIVERY` — التسليم

## Common step status and note inputs

Every step can be updated directly; the API does not enforce prerequisite steps:

```http
PATCH {{baseUrl}}/orders/{{orderId}}/steps/{{stepType}}
```

```json
{
  "status": "IN_PROGRESS",
  "note": "بدأ العمل"
}
```

`status` is required and must be `NOT_STARTED`, `IN_PROGRESS`, `DONE`, `BLOCKED`, or `SKIPPED`. `note` is optional. To update only the step note, use:

```http
PATCH {{baseUrl}}/orders/{{orderId}}/steps/{{stepType}}/note
```

```json
{ "note": "ملاحظة المرحلة" }
```

Operational records below are separate from manually updating a step's status.

## Inputs for each step

### 1. Pattern — `PATTERN`

```http
POST {{baseUrl}}/orders/{{orderId}}/patterns
```

All fields are optional. Dates must be ISO 8601 date/time strings. Attachments must already exist; provide their UUIDs in `attachmentIds` or `files`.

```json
{
  "designerName": "اسم المصمم",
  "receivedAt": "2026-12-21T09:00:00.000Z",
  "stepDate": "2026-12-21T00:00:00.000Z",
  "spreadingLocation": "طاولة المد رقم 1",
  "spreadingDate": "2026-12-21T00:00:00.000Z",
  "note": "ملاحظة الباترون",
  "files": [
    {
      "attachmentId": "{{patternFileAttachmentId}}",
      "note": "ملف المقاسات"
    }
  ]
}
```

### 2. Sample — `SAMPLE`

Create a sample; every body field is optional:

```http
POST {{baseUrl}}/orders/{{orderId}}/samples
```

```json
{
  "performedBy": "اسم الخياط",
  "sampleDate": "2026-12-21T00:00:00.000Z",
  "note": "ملاحظة العينة",
  "decisionNote": "بانتظار موافقة الزبون",
  "attachmentIds": []
}
```

Record the customer's decision using the sample ID returned by the create request:

```http
POST {{baseUrl}}/samples/{{sampleId}}/decision
```

```json
{
  "decision": "APPROVED",
  "note": "تم اعتماد العينة"
}
```

`decision` is required: `APPROVED` or `REJECTED`. `note` is optional.

### 3. Accessories — `ACCESSORIES`

Add an accessory to the order. Use either an existing inventory `materialId` or a custom accessory name:

```http
POST {{baseUrl}}/orders/{{orderId}}/materials
```

```json
{
  "kind": "ACCESSORY",
  "customName": "زر صدفي",
  "customColor": "أبيض",
  "quantity": 200,
  "unit": "حبة",
  "note": "للأكمام"
}
```

For an inventory-linked item, replace `customName` with `"materialId": "{{materialId}}"`. `kind` is required and may be `ACCESSORY` or `ACCESSORY_ASSEMBLY` for accessory items.

Accessory preparation can be tracked per order material and color:

Set `{{orderMaterialId}}` to the accessory's ID from `GET {{baseUrl}}/orders/{{orderId}}/materials`.

```http
POST {{baseUrl}}/orders/{{orderId}}/accessory-prep/ready
```

```json
{
  "orderMaterialId": "{{orderMaterialId}}",
  "accessoryColor": "أبيض",
  "clothColor": "أبيض",
  "quantity": 80,
  "processName": "تجهيز الأزرار",
  "sourcePool": "NOT_SENT",
  "note": "دفعة جاهزة"
}
```

Required: `orderMaterialId`, `accessoryColor`, `quantity` (greater than zero), and `processName`. `clothColor`, `sourcePool` (`NOT_SENT` or `NEEDS_FIX`), and `note` are optional.

### 4. Cloth — `CLOTH`

Add a fabric to the order. Use an existing material ID or provide a custom fabric name:

```http
POST {{baseUrl}}/orders/{{orderId}}/materials
```

```json
{
  "kind": "FABRIC",
  "materialId": "{{materialId}}",
  "quantity": 50,
  "unit": "متر",
  "note": "قماش الطلب",
  "breakdowns": [
    {
      "color": "أبيض",
      "size": "M",
      "quantity": 25
    }
  ]
}
```

`kind` is required. `quantity` must be greater than zero when provided. Breakdown `color` is required; the other breakdown fields, including `size`, `quantity`, and `materialVariantId`, are optional. Fabric supplier information belongs on the inventory material's `supplier` field.

### 5. Cutting — `CUTTING`

First define the order's color/size lines:

```http
POST {{baseUrl}}/orders/{{orderId}}/lines
```

```json
{
  "lines": [
    { "color": "أبيض", "size": "M", "orderedQty": 50 },
    { "color": "أبيض", "size": "L", "orderedQty": 30 }
  ]
}
```

Each line needs a non-empty `color`, a non-empty `size`, and `orderedQty` of at least 1. Save a returned line `id` as `orderLineId`, then record cut quantities:

```http
POST {{baseUrl}}/orders/{{orderId}}/cutting
```

```json
{
  "entries": [
    {
      "orderLineId": "{{orderLineId}}",
      "quantity": 47,
      "note": "تم قص 47 قطعة"
    }
  ]
}
```

`entries` must contain at least one item. Each item requires `orderLineId` and integer `quantity`; `note` is optional.

### 6. Workshop — `WORKSHOP`

Create a workshop if needed (`POST /workshops`), then send a line's pieces:

```http
POST {{baseUrl}}/orders/{{orderId}}/workshop-batches
```

```json
{
  "orderLineId": "{{orderLineId}}",
  "workshopId": "{{workshopId}}",
  "sentQty": 40,
  "ratePerPieceMinor": 15000,
  "section": "SEWING",
  "note": "الدفعة الأولى"
}
```

Required: `orderLineId`, `workshopId`, `sentQty` (integer, at least 1), and `ratePerPieceMinor` (integer, at least 0). `section` is optional (`SEWING` or `BUTTONHOLES`); `note` and `autoCompletePrevious` are optional.

Receive part or all of a batch using its returned `batchId`:

```http
POST {{baseUrl}}/workshop-batches/{{batchId}}/receive
```

```json
{
  "quantity": 25,
  "destination": "READY",
  "note": "استلام جزئي"
}
```

`quantity` is required and at least 1. `destination` is optional (`READY`, `SEWING`, `BUTTONHOLES`, or `NEXT_STEP`).

### 7. Ironing — `IRONING`

```http
POST {{baseUrl}}/orders/{{orderId}}/ironing
```

```json
{
  "orderLineId": "{{orderLineId}}",
  "quantity": 25,
  "note": "تم كوي الدفعة"
}
```

`orderLineId` and integer `quantity` (at least 1) are required. `note` and `autoCompletePrevious` are optional.

Packaging is a separate operation, not a distinct `OrderStepType`:

```http
POST {{baseUrl}}/orders/{{orderId}}/packaging
```

It accepts the same body fields as ironing.

### 8. Accessory fitting — `ACCESSORY_FITTING`

```http
POST {{baseUrl}}/orders/{{orderId}}/accessory-fitting
```

```json
{
  "orderLineId": "{{orderLineId}}",
  "quantity": 25,
  "note": "تم تركيب الأزرار"
}
```

`orderLineId` and integer `quantity` (at least 1) are required. `note` and `autoCompletePrevious` are optional.

### 9. Final check — `FINAL_CHECK`

Record the quality check:

```http
POST {{baseUrl}}/orders/{{orderId}}/quality-checks
```

```json
{
  "orderLineId": "{{orderLineId}}",
  "passedQty": 23,
  "rejectedQty": 2,
  "note": "ملاحظات الفحص"
}
```

`orderLineId` and integer `passedQty` (at least 0) are required. `rejectedQty` is optional and must be an integer of at least 0. `note` and `autoCompletePrevious` are optional.

### 10. Delivery — `DELIVERY`

```http
POST {{baseUrl}}/orders/{{orderId}}/deliveries
```

```json
{
  "note": "تسليم الدفعة الأولى",
  "items": [
    { "orderLineId": "{{orderLineId}}", "quantity": 20 }
  ]
}
```

`items` is required and must contain at least one item. Each item requires `orderLineId` and integer `quantity` of at least 1. `note` and `autoCompletePrevious` are optional.
