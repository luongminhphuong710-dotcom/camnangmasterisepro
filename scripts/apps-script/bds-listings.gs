/**
 * Cẩm nang Masterise – BĐS: Tin ký gửi (Nguồn hàng) & Khách hàng
 *
 * Chủ nhà đăng tin trên web (camnangmasterise.vn/ky-gui-can-ho, 5 ảnh lưu trên Cloudinary)
 *   → mỗi 5 phút tin mới vào tab "Nguồn hàng" (Chờ duyệt) + email báo admin
 *   → admin đổi Trạng thái = OK → tin lên web (Cho thuê / Chuyển nhượng).
 * Khách bấm "Nhận thông tin căn này" / "Đăng ký tìm căn" trên web → tab "Khách hàng" (mỗi 5 phút) + email.
 *
 * - SĐT chủ nhà, khách chỉ nằm trong Sheet, không lên web.
 * - "Gỡ khỏi web" → gỡ tin. "Đã giao dịch" → gỡ tin, giữ trạng thái.
 * - Có thể tự thêm dòng nhập tay (Nguồn: Nhập tay), để trống Mã ký gửi, đổi OK là đăng.
 * - Menu "BĐS" trên Sheet: lấy tin & khách mới ngay, đăng các dòng OK, gợi ý lại căn cho khách đang chọn.
 *
 * Script gắn với file "Cẩm nang Masterise – BĐS (Nguồn hàng & Khách hàng)" (Tiện ích mở rộng → Apps Script).
 * Cài đặt một lần: dán SYNC_SECRET (giống script Gian hàng), chạy setupBds() và cấp quyền. Xem docs/bds-listings.md.
 * Bản trong repo để SYNC_SECRET là "__SECRET__".
 */

var CONFIG = {
  SHEET_ID: '1dRtItn7QIgxOuPgLsdkP5GjAdilwcslPPhaRv64XYYk',
  API_BASE: 'https://www.camnangmasterise.vn/api/store-submissions',
  CONSIGN_PAGE: 'https://www.camnangmasterise.vn/ky-gui-can-ho',
  SYNC_SECRET: '__SECRET__',
  NOTIFY_EMAIL: 'luongminhphuong710@gmail.com',
  SOURCE_SHEET: 'Nguồn hàng',
  LEAD_SHEET: 'Khách hàng',
  GUIDE_SHEET: 'Hướng dẫn',
  MAX_DIRECT_UPLOAD_BYTES: 3.8 * 1024 * 1024
};

var S = {
  ID: 1, SUBMITTED: 2, STATUS: 3, REVIEW_NOTE: 4, TYPE: 5, PROJECT: 6, FLOOR: 7, UNIT_CODE: 8, UNIT: 9, AREA: 10,
  PRICE: 11, PRICE_RAW: 12, FURNITURE: 13, DIRECTION: 14, LEGAL: 15, TITLE: 16, DETAIL: 17, IMAGES: 18, OWNER: 19,
  OWNER_PHONE: 20, OWNER_EMAIL: 21, ROLE: 22, CONTACT_TIME: 23, WEB_ID: 24, WEB_URL: 25, UPDATED: 26, RESULT: 27,
  INTEREST: 28, SOURCE: 29
};
var SOURCE_HEADERS = [
  'Mã ký gửi', 'Thời gian gửi', 'Trạng thái', 'Ghi chú duyệt', 'Hình thức', 'Dự án', 'Tòa / tầng (hiện trên web)',
  'Mã căn (nội bộ)', 'Loại căn', 'Diện tích (m²)', 'Giá (đồng)', 'Giá chủ nhà nhập', 'Nội thất', 'Hướng ban công',
  'Pháp lý / tình trạng', 'Tiêu đề tin', 'Mô tả chi tiết', 'Ảnh (mỗi link một dòng)', 'Chủ nhà', 'SĐT chủ nhà',
  'Email chủ nhà', 'Người gửi là', 'Thời gian liên hệ', 'ID trên web', 'Link trên web', 'Cập nhật lúc', 'Kết quả xử lý',
  'Số khách quan tâm', 'Nguồn'
];

// Tab "Khách hàng" (1-based).
var L = {
  ID: 1, CREATED: 2, STATUS: 3, NAME: 4, PHONE: 5, NEED: 6, PROJECT: 7, UNIT: 8, BUDGET: 9, MESSAGE: 10,
  LISTING_CODE: 11, LISTING_TITLE: 12, LISTING_PRICE: 13, LISTING_URL: 14, SUGGESTIONS: 15, SOURCE: 16, OWNER: 17,
  NOTE: 18, LAST_CONTACT: 19, WEB_SEQ: 20
};
var LEAD_HEADERS = [
  'Mã khách', 'Thời gian', 'Trạng thái', 'Họ tên', 'SĐT', 'Nhu cầu', 'Dự án quan tâm', 'Loại căn', 'Ngân sách', 'Lời nhắn',
  'Mã căn quan tâm', 'Tin quan tâm', 'Giá tin', 'Link tin', 'Căn gợi ý', 'Nguồn', 'Người phụ trách', 'Ghi chú chăm sóc',
  'Lần liên hệ gần nhất', 'Mã trên web'
];

var STATUS = {
  PENDING: 'Chờ duyệt', OK: 'OK', FIX: 'Cần sửa', REJECT: 'Từ chối', WORKING: 'Đang đăng…', DONE: 'Đã đăng',
  ERROR: 'Lỗi', REMOVE: 'Gỡ khỏi web', REMOVED: 'Đã gỡ', SOLD: 'Đã giao dịch'
};
var SOURCE_STATUSES = [STATUS.PENDING, STATUS.OK, STATUS.FIX, STATUS.REJECT, STATUS.WORKING, STATUS.DONE, STATUS.ERROR, STATUS.REMOVE, STATUS.REMOVED, STATUS.SOLD];
var LEAD_STATUSES = ['Mới', 'Đã liên hệ', 'Hẹn xem nhà', 'Đang đàm phán', 'Đã chốt', 'Không phù hợp'];

// ───────────────────────────── Cài đặt ─────────────────────────────

function setupBds() {
  if (CONFIG.SYNC_SECRET === '__SECRET__') throw new Error('Chưa dán SYNC_SECRET (lấy từ script Gian hàng, dòng SYNC_SECRET).');
  var ss = SpreadsheetApp.openById(CONFIG.SHEET_ID);
  ensureSheets_(ss);
  refreshOptions();
  installTriggers_(ss);
  var guide = ss.getSheetByName(CONFIG.GUIDE_SHEET);
  if (guide) {
    guide.getRange('A3:B4').setValues([
      ['Trang đăng tin ký gửi (gửi chủ nhà)', CONFIG.CONSIGN_PAGE],
      ['Đồng bộ với web', 'Đã cài lúc ' + Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'dd/MM/yyyy HH:mm') + ' – tin và khách mới về mỗi 5 phút']
    ]);
  }
  syncFromWeb();
  var message = 'Đã cài đặt xong. Tin ký gửi và khách mới từ web sẽ về Sheet mỗi 5 phút, kèm email báo ' + CONFIG.NOTIFY_EMAIL + '.';
  Logger.log(message);
  return message;
}

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('BĐS')
    .addItem('Lấy tin & khách mới từ web ngay', 'syncFromWeb')
    .addItem('Đăng các dòng OK ngay', 'processPendingRows')
    .addItem('Gợi ý lại căn cho khách đang chọn', 'suggestForSelectedLeads')
    .addToUi();
}

function ensureSheets_(ss) {
  var source = ss.getSheetByName(CONFIG.SOURCE_SHEET) || ss.insertSheet(CONFIG.SOURCE_SHEET);
  if (source.getMaxColumns() < SOURCE_HEADERS.length) source.insertColumnsAfter(source.getMaxColumns(), SOURCE_HEADERS.length - source.getMaxColumns());
  if (source.getRange(1, 1).getValue() !== SOURCE_HEADERS[0] || source.getRange(1, SOURCE_HEADERS.length).getValue() !== SOURCE_HEADERS[SOURCE_HEADERS.length - 1]) {
    source.getRange(1, 1, 1, SOURCE_HEADERS.length).setValues([SOURCE_HEADERS]);
  }
  source.getRange(2, S.STATUS, Math.max(source.getMaxRows() - 1, 1), 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(SOURCE_STATUSES, true).setAllowInvalid(false).build()
  );
  var leads = ss.getSheetByName(CONFIG.LEAD_SHEET) || ss.insertSheet(CONFIG.LEAD_SHEET);
  if (leads.getRange(1, 1).getValue() !== LEAD_HEADERS[0] || leads.getRange(1, LEAD_HEADERS.length).getValue() !== LEAD_HEADERS[LEAD_HEADERS.length - 1]) {
    leads.getRange(1, 1, 1, LEAD_HEADERS.length).setValues([LEAD_HEADERS]);
  }
  leads.getRange(2, L.STATUS, Math.max(leads.getMaxRows() - 1, 1), 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(LEAD_STATUSES, true).setAllowInvalid(false).build()
  );
  return { source: source, leads: leads };
}

// Script riêng của file BĐS: xóa và cài lại trigger của chính script này.
function installTriggers_(ss) {
  ScriptApp.getProjectTriggers().forEach(function (trigger) { ScriptApp.deleteTrigger(trigger); });
  ScriptApp.newTrigger('onBdsEdit').forSpreadsheet(ss).onEdit().create();
  ScriptApp.newTrigger('syncFromWeb').timeBased().everyMinutes(5).create();
  ScriptApp.newTrigger('processPendingRows').timeBased().everyMinutes(10).create();
  ScriptApp.newTrigger('refreshOptions').timeBased().everyDays(1).atHour(6).create();
}

// Danh sách dự án trên web: map tên → id để đăng tin, và danh sách chọn cột Dự án.
function refreshOptions() {
  var data = api_('options', null, 'get');
  var projectMap = {};
  data.projects.forEach(function (p) { projectMap[p.name] = p.id; });
  PropertiesService.getScriptProperties().setProperty('PROJECT_MAP', JSON.stringify(projectMap));
  var sheet = SpreadsheetApp.openById(CONFIG.SHEET_ID).getSheetByName(CONFIG.SOURCE_SHEET);
  if (sheet) {
    sheet.getRange(2, S.PROJECT, Math.max(sheet.getMaxRows() - 1, 1), 1).setDataValidation(
      SpreadsheetApp.newDataValidation().requireValueInList(Object.keys(projectMap).sort(), true).setAllowInvalid(true).build()
    );
  }
}

// ───────────────────────── Đồng bộ từ web ─────────────────────────

function syncFromWeb() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;
  try {
    pullSubmissions_();
    pullLeads_();
  } finally {
    lock.releaseLock();
  }
}

// Tin chủ nhà đăng trên web → dòng "Chờ duyệt" ở Nguồn hàng + email.
function pullSubmissions_() {
  var props = PropertiesService.getScriptProperties();
  var after = Number(props.getProperty('LAST_SUBMISSION_SEQ') || '0');
  var items = api_('submissions&after=' + after, null, 'get').submissions || [];
  if (!items.length) return;
  var sheet = ensureSheets_(SpreadsheetApp.openById(CONFIG.SHEET_ID)).source;
  var rows = items.map(function (item) {
    var row = new Array(SOURCE_HEADERS.length).fill('');
    row[S.ID - 1] = item.code;
    row[S.SUBMITTED - 1] = item.createdAt ? new Date(item.createdAt) : new Date();
    row[S.STATUS - 1] = STATUS.PENDING;
    row[S.TYPE - 1] = item.category;
    row[S.PROJECT - 1] = item.projectName;
    row[S.FLOOR - 1] = item.floor;
    row[S.UNIT_CODE - 1] = asText_(item.unitCode);
    row[S.UNIT - 1] = item.unitType;
    row[S.AREA - 1] = item.area || '';
    row[S.PRICE - 1] = item.price || '';
    row[S.PRICE_RAW - 1] = item.priceRaw;
    row[S.FURNITURE - 1] = item.furniture;
    row[S.DIRECTION - 1] = item.direction;
    row[S.LEGAL - 1] = item.legalStatus;
    row[S.TITLE - 1] = item.title;
    row[S.DETAIL - 1] = item.description;
    row[S.IMAGES - 1] = (item.images || []).join('\n');
    row[S.OWNER - 1] = item.ownerName;
    row[S.OWNER_PHONE - 1] = asText_(item.ownerPhone);
    row[S.OWNER_EMAIL - 1] = item.ownerEmail;
    row[S.ROLE - 1] = item.ownerRole;
    row[S.CONTACT_TIME - 1] = item.contactTime;
    row[S.SOURCE - 1] = 'Web';
    return row;
  });
  var start = sheet.getLastRow() + 1;
  sheet.getRange(start, 1, rows.length, SOURCE_HEADERS.length).setValues(rows);
  sheet.getRange(start, S.SUBMITTED, rows.length, 1).setNumberFormat('dd/MM/yyyy HH:mm');
  sheet.getRange(start, S.PRICE, rows.length, 1).setNumberFormat('#,##0');
  props.setProperty('LAST_SUBMISSION_SEQ', String(items[items.length - 1].seq));
  sendSubmissionsEmail_(sheet, start, items);
}

function sendSubmissionsEmail_(sheet, startRow, items) {
  var link = sheet.getParent().getUrl() + '#gid=' + sheet.getSheetId() + '&range=A' + startRow;
  var blocks = items.map(function (item) {
    var title = item.title || [item.category, item.unitType, item.projectName].join(' · ');
    var photos = (item.images || []).map(function (url, i) {
      var thumb = url.replace('/image/upload/', '/image/upload/c_fill,w_160,h_120/');
      return '<a href="' + escape_(url) + '"><img src="' + escape_(thumb) + '" width="160" height="120" alt="Ảnh ' + (i + 1) +
        '" style="border-radius:6px;margin:0 6px 6px 0;object-fit:cover"></a>';
    }).join('');
    var facts = [
      ['Mã', item.code], ['Hình thức', item.category], ['Dự án', item.projectName], ['Tòa / tầng', item.floor],
      ['Loại căn', item.unitType], ['Diện tích', item.area ? formatNumber_(item.area) + ' m²' : ''],
      ['Giá', (item.priceLabel || '') + (item.priceRaw ? ' (chủ nhà nhập: ' + item.priceRaw + ')' : '')],
      ['Nội thất', item.furniture], ['Liên hệ', item.ownerName + ' – ' + item.ownerPhone + ' (' + item.ownerRole + ')']
    ].map(function (line) {
      return '<tr><td style="padding:3px 12px 3px 0;color:#666">' + escape_(line[0]) + '</td><td><b>' + escape_(line[1] || '—') + '</b></td></tr>';
    }).join('');
    return '<div style="border:1px solid #e5e0d8;border-radius:8px;padding:12px 14px;margin:12px 0">' +
      '<p style="margin:0 0 8px;font-size:15px"><b>' + escape_(title) + '</b></p><table>' + facts + '</table>' +
      '<p style="margin:8px 0 4px;color:#555">' + escape_(String(item.description || '').slice(0, 300)) + '</p>' + photos + '</div>';
  }).join('');
  MailApp.sendEmail({
    to: CONFIG.NOTIFY_EMAIL,
    subject: '[Cẩm nang] ' + items.length + ' tin ký gửi mới chờ duyệt' +
      (items.length === 1 ? ': ' + items[0].category + ' ' + items[0].unitType + ' – ' + items[0].projectName : ''),
    htmlBody: '<div style="font-family:Arial,sans-serif;font-size:14px"><p>Có <b>' + items.length +
      '</b> tin ký gửi mới đăng trên web, đang chờ bạn duyệt.</p>' + blocks +
      '<p style="margin-top:16px"><a href="' + link + '" style="background:#0b3b60;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Mở tab Nguồn hàng để duyệt</a></p>' +
      '<p style="color:#666">Sửa tiêu đề, giá, mô tả nếu cần rồi đổi cột <b>Trạng thái</b> thành <b>OK</b> để đăng lên web. ' +
      'Không đăng thì chọn <b>Từ chối</b>.</p></div>',
    name: 'Cẩm nang Masterise'
  });
}

// ───────────────────────────── Duyệt & đăng ─────────────────────────────

function onBdsEdit(e) {
  if (!e || !e.range) return;
  var sheet = e.range.getSheet();
  var firstCol = e.range.getColumn();
  var lastCol = firstCol + e.range.getNumColumns() - 1;
  if (sheet.getName() === CONFIG.SOURCE_SHEET && S.STATUS >= firstCol && S.STATUS <= lastCol) {
    processPendingRows();
  }
  // Khách hàng: đổi trạng thái chăm sóc → ghi ngày liên hệ gần nhất.
  if (sheet.getName() === CONFIG.LEAD_SHEET && L.STATUS >= firstCol && L.STATUS <= lastCol && e.range.getRow() > 1) {
    for (var r = e.range.getRow(); r < e.range.getRow() + e.range.getNumRows(); r++) {
      var status = String(sheet.getRange(r, L.STATUS).getValue()).trim();
      if (status && status !== 'Mới') sheet.getRange(r, L.LAST_CONTACT).setValue(new Date()).setNumberFormat('dd/MM/yyyy');
    }
  }
}

function processPendingRows() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    var sheet = SpreadsheetApp.openById(CONFIG.SHEET_ID).getSheetByName(CONFIG.SOURCE_SHEET);
    if (!sheet || sheet.getLastRow() < 2) return;
    var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, SOURCE_HEADERS.length).getValues();
    for (var i = 0; i < values.length; i++) {
      var status = String(values[i][S.STATUS - 1]).trim();
      var hasWebLink = String(values[i][S.WEB_URL - 1]).trim() !== '';
      if (status === STATUS.OK) publishRow_(sheet, i + 2);
      else if (status === STATUS.REMOVE) unpublishRow_(sheet, i + 2, STATUS.REMOVED);
      else if (status === STATUS.SOLD && hasWebLink) unpublishRow_(sheet, i + 2, STATUS.SOLD);
    }
  } finally {
    lock.releaseLock();
  }
}

function publishRow_(sheet, rowIndex) {
  var raw = sheet.getRange(rowIndex, 1, 1, SOURCE_HEADERS.length).getValues()[0];
  var shown = sheet.getRange(rowIndex, 1, 1, SOURCE_HEADERS.length).getDisplayValues()[0];
  var cell = function (col) { return String(shown[col - 1] || '').trim(); };
  sheet.getRange(rowIndex, S.STATUS).setValue(STATUS.WORKING);
  SpreadsheetApp.flush();
  try {
    if (!cell(S.ID)) {
      var newId = nextId_('NEXT_MANUAL_ID', 'BDS-N');
      sheet.getRange(rowIndex, S.ID).setValue(newId);
      shown[S.ID - 1] = newId;
    }
    if (!cell(S.TYPE) || !cell(S.PROJECT) || !cell(S.UNIT)) throw new Error('Thiếu Hình thức, Dự án hoặc Loại căn.');
    var price = typeof raw[S.PRICE - 1] === 'number' ? raw[S.PRICE - 1] : parseAmount_(cell(S.PRICE) || cell(S.PRICE_RAW), true);
    var area = typeof raw[S.AREA - 1] === 'number' ? raw[S.AREA - 1] : parseAmount_(cell(S.AREA), false);
    var title = cell(S.TITLE) || autoTitle_(cell(S.TYPE), cell(S.UNIT), area, cell(S.PROJECT));
    if (!cell(S.TITLE)) sheet.getRange(rowIndex, S.TITLE).setValue(title);

    var images = extractLinks_(cell(S.IMAGES)).map(uploadImage_);
    var projectMap = JSON.parse(PropertiesService.getScriptProperties().getProperty('PROJECT_MAP') || '{}');
    var result = api_('publish', {
      submissionId: cell(S.ID),
      storeId: cell(S.WEB_ID),
      store: {
        name: title,
        project: projectMap[cell(S.PROJECT)] || cell(S.PROJECT),
        category: cell(S.TYPE),
        floor: cell(S.FLOOR),
        hours: '',
        phone: '',
        note: shortNote_(cell(S.UNIT), area, cell(S.FURNITURE), cell(S.DETAIL)),
        detail: cell(S.DETAIL),
        images: images,
        listing: {
          unitType: cell(S.UNIT),
          price: price || '',
          area: area || '',
          furniture: cell(S.FURNITURE),
          direction: cell(S.DIRECTION),
          legalStatus: cell(S.LEGAL)
        }
      }
    });
    sheet.getRange(rowIndex, S.WEB_ID, 1, 4).setValues([[
      result.storeId, result.url, new Date(),
      (result.created ? 'Đã đăng mới trên web' : 'Đã cập nhật trên web') + ' (' + result.images + ' ảnh)'
    ]]);
    sheet.getRange(rowIndex, S.UPDATED).setNumberFormat('dd/MM/yyyy HH:mm');
    if (price && typeof raw[S.PRICE - 1] !== 'number') sheet.getRange(rowIndex, S.PRICE).setValue(price).setNumberFormat('#,##0');
    sheet.getRange(rowIndex, S.STATUS).setValue(STATUS.DONE);
  } catch (err) {
    var message = String(err && err.message ? err.message : err);
    sheet.getRange(rowIndex, S.RESULT).setValue('Lỗi: ' + message);
    sheet.getRange(rowIndex, S.UPDATED).setValue(new Date()).setNumberFormat('dd/MM/yyyy HH:mm');
    sheet.getRange(rowIndex, S.STATUS).setValue(STATUS.ERROR);
    notifyError_(cell(S.ID), cell(S.TITLE) || cell(S.PROJECT), message);
  }
  SpreadsheetApp.flush();
}

function unpublishRow_(sheet, rowIndex, finalStatus) {
  var id = String(sheet.getRange(rowIndex, S.ID).getValue()).trim();
  var storeId = String(sheet.getRange(rowIndex, S.WEB_ID).getValue()).trim();
  try {
    var result = api_('unpublish', { submissionId: id, storeId: storeId });
    var note = result.removed ? 'Đã gỡ khỏi web' : (result.message || 'Không có trên web');
    if (finalStatus === STATUS.SOLD) note += ' (đã giao dịch)';
    sheet.getRange(rowIndex, S.RESULT).setValue(note);
    sheet.getRange(rowIndex, S.WEB_URL).setValue('');
    sheet.getRange(rowIndex, S.UPDATED).setValue(new Date()).setNumberFormat('dd/MM/yyyy HH:mm');
    sheet.getRange(rowIndex, S.STATUS).setValue(finalStatus);
  } catch (err) {
    sheet.getRange(rowIndex, S.RESULT).setValue('Lỗi khi gỡ: ' + (err && err.message ? err.message : err));
    if (finalStatus !== STATUS.SOLD) sheet.getRange(rowIndex, S.STATUS).setValue(STATUS.ERROR);
  }
}

function autoTitle_(type, unit, area, project) {
  return [type, 'căn', unit, area ? formatNumber_(area) + ' m²' : '', project].filter(Boolean).join(' ');
}

function shortNote_(unit, area, furniture, detail) {
  var facts = [unit, area ? formatNumber_(area) + ' m²' : '', furniture ? 'Nội thất ' + furniture.toLowerCase() : ''].filter(Boolean).join(' · ');
  var firstLine = String(detail || '').split(/\r?\n/)[0].trim();
  var text = facts + (firstLine ? '. ' + firstLine : '');
  return text.length > 200 ? text.slice(0, 197) + '…' : text;
}

// ───────────────────────── Khách hàng từ web ─────────────────────────

// Khách để lại thông tin trên web → dòng "Mới" ở Khách hàng + email.
function pullLeads_() {
  var props = PropertiesService.getScriptProperties();
  var after = Number(props.getProperty('LAST_LEAD_SEQ') || '0');
  var leads = (api_('leads&after=' + after, null, 'get').leads || []);
  if (!leads.length) return;

  var ss = SpreadsheetApp.openById(CONFIG.SHEET_ID);
  var sheets = ensureSheets_(ss);
  var sources = readSources_(sheets.source);
  var codeByWebId = {};
  sources.forEach(function (item) { if (item.webId) codeByWebId[item.webId] = item.code; });

  var rows = leads.map(function (lead) {
    var row = new Array(LEAD_HEADERS.length).fill('');
    row[L.ID - 1] = nextId_('NEXT_LEAD_ID', 'KH-');
    row[L.CREATED - 1] = lead.createdAt ? new Date(lead.createdAt) : new Date();
    row[L.STATUS - 1] = 'Mới';
    row[L.NAME - 1] = lead.name;
    row[L.PHONE - 1] = asText_(lead.phone);
    row[L.NEED - 1] = lead.need;
    row[L.PROJECT - 1] = lead.projectName;
    row[L.UNIT - 1] = lead.unitType;
    row[L.BUDGET - 1] = lead.budget;
    row[L.MESSAGE - 1] = lead.message;
    row[L.LISTING_CODE - 1] = lead.storeId ? (codeByWebId[lead.storeId] || ('WEB-' + lead.storeId)) : '';
    row[L.LISTING_TITLE - 1] = lead.storeName;
    row[L.LISTING_PRICE - 1] = lead.priceLabel;
    row[L.LISTING_URL - 1] = lead.storeUrl;
    row[L.SUGGESTIONS - 1] = suggest_(lead.need, lead.projectName, lead.unitType, row[L.LISTING_CODE - 1], sources);
    row[L.SOURCE - 1] = lead.storeId ? 'Trang tin (' + (lead.category || 'BĐS') + ')' : 'Form tìm căn trên web';
    row[L.WEB_SEQ - 1] = lead.seq;
    return row;
  });

  var start = sheets.leads.getLastRow() + 1;
  sheets.leads.getRange(start, 1, rows.length, LEAD_HEADERS.length).setValues(rows);
  sheets.leads.getRange(start, L.CREATED, rows.length, 1).setNumberFormat('dd/MM/yyyy HH:mm');
  props.setProperty('LAST_LEAD_SEQ', String(leads[leads.length - 1].seq));
  updateInterestCounts_(sheets.source, sheets.leads);
  sendLeadsEmail_(sheets.leads, start, rows);
}

function readSources_(sheet) {
  if (sheet.getLastRow() < 2) return [];
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, SOURCE_HEADERS.length).getValues().map(function (row) {
    return {
      code: String(row[S.ID - 1]).trim(),
      status: String(row[S.STATUS - 1]).trim(),
      type: String(row[S.TYPE - 1]).trim(),
      project: String(row[S.PROJECT - 1]).trim(),
      unit: String(row[S.UNIT - 1]).trim(),
      price: typeof row[S.PRICE - 1] === 'number' ? row[S.PRICE - 1] : 0,
      area: row[S.AREA - 1],
      webId: String(row[S.WEB_ID - 1]).trim()
    };
  });
}

// Căn đang đăng phù hợp: đúng hình thức (Thuê → Cho thuê, Mua → Chuyển nhượng), cùng dự án và loại căn nếu khách có chọn.
function suggest_(need, project, unit, ownCode, sources) {
  var type = need === 'Thuê' ? 'Cho thuê' : need === 'Mua' ? 'Chuyển nhượng' : '';
  var matches = sources.filter(function (item) {
    return item.status === STATUS.DONE && item.code !== ownCode &&
      (!type || item.type === type) && (!project || item.project === project) && (!unit || item.unit === unit);
  });
  return matches.slice(0, 5).map(function (item) {
    return item.code + ' (' + [item.unit, item.area ? formatNumber_(item.area) + ' m²' : '', item.price ? priceLabel_(item.price, item.type) : ''].filter(Boolean).join(', ') + ')';
  }).join('\n');
}

function suggestForSelectedLeads() {
  var ss = SpreadsheetApp.openById(CONFIG.SHEET_ID);
  var sheet = ss.getActiveSheet();
  if (sheet.getName() !== CONFIG.LEAD_SHEET) {
    SpreadsheetApp.getUi().alert('Chọn các dòng khách ở tab "' + CONFIG.LEAD_SHEET + '" rồi chạy lại.');
    return;
  }
  var range = sheet.getActiveRange();
  var sources = readSources_(ss.getSheetByName(CONFIG.SOURCE_SHEET));
  for (var r = Math.max(range.getRow(), 2); r < range.getRow() + range.getNumRows(); r++) {
    var row = sheet.getRange(r, 1, 1, LEAD_HEADERS.length).getDisplayValues()[0];
    sheet.getRange(r, L.SUGGESTIONS).setValue(
      suggest_(row[L.NEED - 1], row[L.PROJECT - 1], row[L.UNIT - 1], row[L.LISTING_CODE - 1], sources) || 'Chưa có căn phù hợp'
    );
  }
}

function updateInterestCounts_(sourceSheet, leadSheet) {
  if (sourceSheet.getLastRow() < 2) return;
  var counts = {};
  if (leadSheet.getLastRow() > 1) {
    leadSheet.getRange(2, L.LISTING_CODE, leadSheet.getLastRow() - 1, 1).getValues().forEach(function (row) {
      var code = String(row[0]).trim();
      if (code) counts[code] = (counts[code] || 0) + 1;
    });
  }
  var codes = sourceSheet.getRange(2, S.ID, sourceSheet.getLastRow() - 1, 1).getValues();
  sourceSheet.getRange(2, S.INTEREST, codes.length, 1).setValues(codes.map(function (row) {
    var code = String(row[0]).trim();
    return [code ? (counts[code] || 0) : ''];
  }));
}

function sendLeadsEmail_(sheet, startRow, rows) {
  var link = sheet.getParent().getUrl() + '#gid=' + sheet.getSheetId() + '&range=A' + startRow;
  var items = rows.map(function (row) {
    return '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee"><b>' + escape_(row[L.NAME - 1]) + '</b><br>' +
      escape_(plain_(row[L.PHONE - 1])) + '</td><td style="padding:6px 10px;border-bottom:1px solid #eee">' +
      escape_(row[L.NEED - 1] || '') + ' ' + escape_(row[L.LISTING_TITLE - 1] || [row[L.PROJECT - 1], row[L.UNIT - 1], row[L.BUDGET - 1]].filter(Boolean).join(' · ') || 'Tìm căn') +
      (row[L.LISTING_CODE - 1] ? ' <span style="color:#666">(' + escape_(row[L.LISTING_CODE - 1]) + ')</span>' : '') +
      (row[L.MESSAGE - 1] ? '<br><i style="color:#555">' + escape_(row[L.MESSAGE - 1]) + '</i>' : '') + '</td></tr>';
  }).join('');
  var html = '<div style="font-family:Arial,sans-serif;font-size:14px">' +
    '<p>Có <b>' + rows.length + '</b> khách mới quan tâm BĐS trên Cẩm nang Masterise.</p>' +
    '<table style="border-collapse:collapse">' + items + '</table>' +
    '<p style="margin-top:16px"><a href="' + link + '" style="background:#0b3b60;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Mở tab Khách hàng</a></p></div>';
  MailApp.sendEmail({
    to: CONFIG.NOTIFY_EMAIL,
    subject: '[Cẩm nang] ' + rows.length + ' khách mới quan tâm BĐS' + (rows.length === 1 ? ': ' + rows[0][L.NAME - 1] : ''),
    htmlBody: html,
    name: 'Cẩm nang Masterise'
  });
}

// ───────────────────────────── Ảnh ─────────────────────────────

function uploadImage_(link) {
  var driveId = driveIdFromUrl_(link);
  if (!driveId) return link;
  var props = PropertiesService.getScriptProperties();
  var cached = props.getProperty('img:' + driveId);
  if (cached) return cached;
  var file = DriveApp.getFileById(driveId);
  var blob = file.getBlob();
  if (blob.getBytes().length > CONFIG.MAX_DIRECT_UPLOAD_BYTES) blob = driveThumbnail_(driveId, file.getName());
  var response = UrlFetchApp.fetch(CONFIG.API_BASE + '?action=upload-image', {
    method: 'post',
    headers: { 'x-store-sync-secret': CONFIG.SYNC_SECRET },
    payload: { file: blob, name: file.getName() },
    muteHttpExceptions: true
  });
  var data = parseResponse_(response);
  props.setProperty('img:' + driveId, data.url);
  return data.url;
}

function driveThumbnail_(driveId, name) {
  var token = ScriptApp.getOAuthToken();
  var meta = JSON.parse(UrlFetchApp.fetch(
    'https://www.googleapis.com/drive/v3/files/' + driveId + '?fields=thumbnailLink',
    { headers: { Authorization: 'Bearer ' + token } }
  ).getContentText());
  if (!meta.thumbnailLink) throw new Error('Ảnh "' + name + '" lớn hơn 4MB và chưa có bản thu nhỏ. Thử lại sau vài phút.');
  var url = meta.thumbnailLink.replace(/=s\d+$/, '=s1600');
  return UrlFetchApp.fetch(url, { headers: { Authorization: 'Bearer ' + token } }).getBlob().setName(name);
}

function driveIdFromUrl_(link) {
  if (!/drive\.google\.com|docs\.google\.com/i.test(link)) return '';
  var match = link.match(/[?&]id=([\w-]{10,})/) || link.match(/\/d\/([\w-]{10,})/);
  return match ? match[1] : '';
}

// ───────────────────────────── Tiện ích ─────────────────────────────

function nextId_(key, prefix) {
  var props = PropertiesService.getScriptProperties();
  var next = Number(props.getProperty(key) || '1');
  props.setProperty(key, String(next + 1));
  return prefix + ('000' + next).slice(-4);
}

// "15 triệu" → 15000000, "5,2 tỷ" → 5200000000, "15.000.000" → 15000000; diện tích "65,5" → 65.5.
function parseAmount_(value, isMoney) {
  var text = String(value || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/\s+/g, '');
  if (!text) return 0;
  var unit = isMoney ? (/ty/.test(text) ? 1e9 : /trieu|tr\b|tr$|tr\//.test(text) ? 1e6 : 1) : 1;
  var part = (text.match(/\d[\d.,]*/) || [''])[0];
  var plainNumber = /^\d{1,3}([.,]\d{3})+$/.test(part) ? part.replace(/[.,]/g, '') : part.replace(',', '.');
  var number = Number(plainNumber) * unit;
  if (!isFinite(number) || number <= 0) return 0;
  return isMoney ? Math.round(number) : Math.round(number * 10) / 10;
}

function priceLabel_(price, type) {
  var amount = price >= 1e9 ? formatNumber_(price / 1e9) + ' tỷ' : price >= 1e6 ? formatNumber_(price / 1e6) + ' triệu' : formatNumber_(price) + ' đ';
  return type === 'Cho thuê' ? amount + '/tháng' : amount;
}

function formatNumber_(value) {
  return String(Math.round(Number(value) * 100) / 100).replace('.', ',');
}

function asText_(value) {
  return value ? "'" + value : '';
}

function plain_(value) {
  return String(value || '').replace(/^'/, '');
}

function extractLinks_(text) {
  return String(text || '')
    .split(/[\s,]+/)
    .map(function (part) { return part.trim(); })
    .filter(function (part) { return /^https?:\/\//i.test(part); })
    .filter(function (part, index, list) { return list.indexOf(part) === index; });
}

function api_(action, body, method) {
  var options = {
    method: method || 'post',
    headers: { 'x-store-sync-secret': CONFIG.SYNC_SECRET },
    muteHttpExceptions: true
  };
  if (body) {
    options.contentType = 'application/json';
    options.payload = JSON.stringify(body);
  }
  return parseResponse_(UrlFetchApp.fetch(CONFIG.API_BASE + '?action=' + action, options));
}

function parseResponse_(response) {
  var code = response.getResponseCode();
  var text = response.getContentText();
  var data;
  try { data = JSON.parse(text); } catch (err) { data = { message: text.slice(0, 300) }; }
  if (code >= 300) throw new Error(data.message || ('Web trả lỗi HTTP ' + code));
  return data;
}

function notifyError_(id, name, message) {
  try {
    MailApp.sendEmail({
      to: CONFIG.NOTIFY_EMAIL,
      subject: '[Cẩm nang] Lỗi khi đăng tin BĐS ' + name + ' (' + id + ')',
      htmlBody: '<p>Không đăng được tin <b>' + escape_(name) + '</b>.</p><p>Lý do: ' + escape_(message) +
        '</p><p>Sửa dòng trong tab Nguồn hàng rồi đổi Trạng thái về <b>OK</b> để thử lại.</p>',
      name: 'Cẩm nang Masterise'
    });
  } catch (err) {
    Logger.log(err);
  }
}

function escape_(value) {
  return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
