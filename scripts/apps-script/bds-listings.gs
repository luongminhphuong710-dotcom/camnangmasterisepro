/**
 * Cẩm nang Masterise – BĐS: Ký gửi căn hộ (Nguồn hàng) & Khách hàng
 *
 * Form "Ký gửi căn hộ"  →  tab "Nguồn hàng" (Chờ duyệt)  →  Trạng thái = OK  →  tin lên web (Cho thuê / Chuyển nhượng)
 * Khách bấm "Nhận thông tin căn này" / "Đăng ký tìm căn" trên web  →  tab "Khách hàng" (mỗi 5 phút)
 *
 * - Chủ nhà gửi Form: thêm dòng "Chờ duyệt" vào "Nguồn hàng" + email báo. SĐT chủ nhà KHÔNG lên web.
 * - Đổi Trạng thái = OK: tải ảnh, đăng/cập nhật tin trên web, ghi link. "Gỡ khỏi web" → gỡ. "Đã giao dịch" → gỡ, giữ trạng thái.
 * - Mỗi 5 phút (pullLeads): lấy khách mới từ web vào "Khách hàng", nối với mã căn, gợi ý căn phù hợp, email báo.
 * - Menu "BĐS" trên Sheet: lấy khách mới ngay, đăng các dòng OK, gợi ý lại căn cho khách đang chọn.
 *
 * Script gắn với file "Cẩm nang Masterise – BĐS (Nguồn hàng & Khách hàng)" (Tiện ích mở rộng → Apps Script).
 * Cài đặt một lần: dán SYNC_SECRET (giống script Gian hàng), chạy setupBds() và cấp quyền. Xem docs/bds-listings.md.
 * Bản trong repo để SYNC_SECRET là "__SECRET__".
 */

var CONFIG = {
  SHEET_ID: '1dRtItn7QIgxOuPgLsdkP5GjAdilwcslPPhaRv64XYYk',
  FOLDER_ID: '1B3lf-7at78zTn55XvGeslbXZ9aY-6ppW',
  API_BASE: 'https://www.camnangmasterise.vn/api/store-submissions',
  SYNC_SECRET: '__SECRET__',
  NOTIFY_EMAIL: 'luongminhphuong710@gmail.com',
  FORM_TITLE: 'Ký gửi căn hộ – Cẩm nang Masterise',
  SOURCE_SHEET: 'Nguồn hàng',
  LEAD_SHEET: 'Khách hàng',
  RAW_SHEET: 'Dữ liệu Form ký gửi (gốc)',
  GUIDE_SHEET: 'Hướng dẫn',
  MAX_DIRECT_UPLOAD_BYTES: 3.8 * 1024 * 1024
};

var Q = {
  TYPE: 'Hình thức',
  PROJECT: 'Dự án',
  FLOOR: 'Tòa / tầng',
  UNIT_CODE: 'Mã căn',
  UNIT: 'Loại căn',
  AREA: 'Diện tích (m²)',
  PRICE: 'Giá mong muốn',
  FURNITURE: 'Nội thất',
  DIRECTION: 'Hướng ban công',
  LEGAL: 'Pháp lý / tình trạng',
  TITLE: 'Tiêu đề tin',
  DETAIL: 'Mô tả căn hộ',
  IMAGES: 'Ảnh căn hộ',
  IMAGE_LINKS: 'Link ảnh (nếu không tải ảnh lên được)',
  OWNER: 'Họ tên',
  OWNER_PHONE: 'Số điện thoại',
  OWNER_EMAIL: 'Email',
  ROLE: 'Bạn là',
  CONTACT_TIME: 'Thời gian liên hệ thuận tiện',
  CONSENT: 'Xác nhận'
};

// Tab "Nguồn hàng" (1-based).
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

var FALLBACK = {
  projectNames: [
    'Grand Marina, Saigon', 'HaNoi Seasons Garden', 'LUMIÈRE Evergreen', 'LUMIÈRE Midtown', 'LUMIÈRE Orient Pearl',
    'LUMIÈRE Riverside', 'Lumeire Ocean Crest', 'Masteri An Phú', 'Masteri Centre Point', 'Masteri Cosmo Central',
    'Masteri Era Landmark', 'Masteri Grand Coast', 'Masteri Lakeside', 'Masteri Rivera Danang', 'Masteri Trinity Square',
    'Masteri Waterfront', 'Masteri West Heights', 'The Global City'
  ],
  types: ['Cho thuê', 'Chuyển nhượng'],
  unitTypes: ['Studio', '1PN', '1PN+1', '2PN', '2PN+1', '3PN', '4PN', 'Duplex', 'Penthouse', 'Shophouse', 'Nhà phố', 'Biệt thự'],
  furniture: ['Nhà trống', 'Cơ bản', 'Đầy đủ', 'Cao cấp'],
  directions: ['Đông', 'Tây', 'Nam', 'Bắc', 'Đông Nam', 'Đông Bắc', 'Tây Nam', 'Tây Bắc']
};

// ───────────────────────────── Cài đặt ─────────────────────────────

function setupBds() {
  if (CONFIG.SYNC_SECRET === '__SECRET__') throw new Error('Chưa dán SYNC_SECRET (lấy từ script Gian hàng, dòng SYNC_SECRET).');
  var ss = SpreadsheetApp.openById(CONFIG.SHEET_ID);
  ensureSheets_(ss);
  var options = fetchOptions_();
  var props = PropertiesService.getScriptProperties();

  var form = getForm_();
  if (!form) {
    form = buildForm_(options);
    props.setProperty('FORM_ID', form.getId());
    form.setDestination(FormApp.DestinationType.SPREADSHEET, CONFIG.SHEET_ID);
    DriveApp.getFileById(form.getId()).moveTo(DriveApp.getFolderById(CONFIG.FOLDER_ID));
    SpreadsheetApp.flush();
    Utilities.sleep(2000);
    renameRawSheet_(ss, form);
  }
  applyOptions_(form, ss, options);
  installTriggers_(ss);
  var formUrl = shortUrl_(form);
  writeGuideLinks_(ss, form, formUrl);
  api_('consign-form', { url: formUrl });
  pullLeads();

  var message = 'Đã cài đặt xong.\nForm ký gửi: ' + formUrl + '\nForm để sửa: ' + form.getEditUrl() +
    '\nNút "Ký gửi căn hộ" trên web đã trỏ tới Form này.' +
    '\nCòn 1 bước: mở Form để sửa, thêm câu hỏi "Tải tệp lên" tên đúng "' + Q.IMAGES + '" (không bắt buộc).';
  Logger.log(message);
  return message;
}

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('BĐS')
    .addItem('Lấy khách mới từ web ngay', 'pullLeads')
    .addItem('Đăng các dòng OK ngay', 'processPendingRows')
    .addItem('Gợi ý lại căn cho khách đang chọn', 'suggestForSelectedLeads')
    .addToUi();
}

function getForm_() {
  var id = PropertiesService.getScriptProperties().getProperty('FORM_ID');
  if (!id) return null;
  try { return FormApp.openById(id); } catch (err) { return null; }
}

function buildForm_(options) {
  var form = FormApp.create(CONFIG.FORM_TITLE);
  form.setDescription(
    'Ký gửi căn hộ cho thuê hoặc chuyển nhượng trên Cẩm nang Masterise (camnangmasterise.vn), miễn phí.\n' +
    'Ban quản trị duyệt tin trước khi đăng. Số điện thoại của bạn được bảo mật: khách quan tâm sẽ liên hệ qua Cẩm nang Masterise.'
  );
  form.setConfirmationMessage('Cảm ơn bạn! Cẩm nang Masterise sẽ liên hệ xác nhận và đăng tin trong thời gian sớm nhất.');
  form.setCollectEmail(false);
  form.setAllowResponseEdits(false);
  form.setShowLinkToRespondAgain(true);

  var phonePattern = FormApp.createTextValidation()
    .requireTextMatchesPattern('^[0-9 .+()\\-]{9,20}$')
    .setHelpText('Nhập số điện thoại hợp lệ, ví dụ 0912 345 678')
    .build();
  var numberPattern = FormApp.createTextValidation()
    .requireTextMatchesPattern('^[0-9]+([.,][0-9]+)?$')
    .setHelpText('Chỉ nhập số, ví dụ 75 hoặc 65,5')
    .build();

  form.addSectionHeaderItem().setTitle('Thông tin căn hộ').setHelpText('Phần này hiển thị trên web sau khi được duyệt (trừ Mã căn).');
  form.addMultipleChoiceItem().setTitle(Q.TYPE).setChoiceValues(options.types).setRequired(true);
  form.addListItem().setTitle(Q.PROJECT).setChoiceValues(options.projectNames).setRequired(true);
  form.addTextItem().setTitle(Q.FLOOR).setHelpText('Hiển thị trên web. Ví dụ: Tòa M1, tầng trung').setRequired(true);
  form.addTextItem().setTitle(Q.UNIT_CODE).setHelpText('Chỉ ban quản trị xem, không hiển thị trên web (không bắt buộc).');
  form.addListItem().setTitle(Q.UNIT).setChoiceValues(options.unitTypes).setRequired(true);
  form.addTextItem().setTitle(Q.AREA).setValidation(numberPattern).setRequired(true);
  form.addTextItem().setTitle(Q.PRICE)
    .setHelpText('Cho thuê: giá mỗi tháng, ví dụ 15 triệu. Chuyển nhượng: tổng giá, ví dụ 5,2 tỷ.').setRequired(true);
  form.addMultipleChoiceItem().setTitle(Q.FURNITURE).setChoiceValues(options.furniture).setRequired(true);
  form.addListItem().setTitle(Q.DIRECTION).setChoiceValues(['Chưa rõ'].concat(options.directions));
  form.addTextItem().setTitle(Q.LEGAL).setHelpText('Ví dụ: Sổ hồng lâu dài, HĐMB, đang có khách thuê đến 03/2027 (không bắt buộc).');
  form.addTextItem().setTitle(Q.TITLE).setHelpText('Để trống, ban quản trị sẽ đặt tiêu đề.');
  form.addParagraphTextItem().setTitle(Q.DETAIL).setHelpText('Vị trí trong tòa, view, tiện ích, thời gian xem nhà, điều kiện thuê…').setRequired(true);
  form.addParagraphTextItem().setTitle(Q.IMAGE_LINKS)
    .setHelpText('Dán link ảnh Google Drive / Google Photos, mỗi link một dòng (không bắt buộc).');

  form.addSectionHeaderItem().setTitle('Thông tin liên hệ').setHelpText('Chỉ ban quản trị xem, không hiển thị trên web.');
  form.addTextItem().setTitle(Q.OWNER).setRequired(true);
  form.addTextItem().setTitle(Q.OWNER_PHONE).setValidation(phonePattern).setRequired(true);
  form.addTextItem().setTitle(Q.OWNER_EMAIL).setValidation(
    FormApp.createTextValidation().requireTextIsEmail().setHelpText('Email chưa đúng định dạng').build()
  );
  form.addMultipleChoiceItem().setTitle(Q.ROLE).setChoiceValues(['Chủ nhà', 'Người được chủ nhà ủy quyền', 'Môi giới']).setRequired(true);
  form.addTextItem().setTitle(Q.CONTACT_TIME).setHelpText('Ví dụ: buổi tối sau 19h (không bắt buộc).');
  form.addCheckboxItem().setTitle(Q.CONSENT)
    .setChoiceValues(['Tôi xác nhận thông tin trên là đúng và đồng ý để Cẩm nang Masterise đăng tin, lưu thông tin liên hệ để kết nối với khách quan tâm'])
    .setRequired(true);
  return form;
}

function renameRawSheet_(ss, form) {
  var formId = form.getId();
  ss.getSheets().forEach(function (sheet) {
    var url = sheet.getFormUrl();
    if (url && url.indexOf(formId) !== -1 && sheet.getName() !== CONFIG.RAW_SHEET) {
      sheet.setName(CONFIG.RAW_SHEET);
      sheet.setTabColor('#9e9e9e');
    }
  });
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
  ScriptApp.newTrigger('onConsignFormSubmit').forSpreadsheet(ss).onFormSubmit().create();
  ScriptApp.newTrigger('onBdsEdit').forSpreadsheet(ss).onEdit().create();
  ScriptApp.newTrigger('pullLeads').timeBased().everyMinutes(5).create();
  ScriptApp.newTrigger('processPendingRows').timeBased().everyMinutes(10).create();
  ScriptApp.newTrigger('refreshOptions').timeBased().everyDays(1).atHour(6).create();
}

function writeGuideLinks_(ss, form, formUrl) {
  var guide = ss.getSheetByName(CONFIG.GUIDE_SHEET);
  if (!guide) return;
  guide.getRange('B3').setValue(formUrl);
  guide.getRange('B4').setValue(form.getEditUrl());
}

function shortUrl_(form) {
  try { return form.shortenFormUrl(form.getPublishedUrl()); } catch (err) { return form.getPublishedUrl(); }
}

// ───────────────────────── Danh sách chọn ─────────────────────────

function fetchOptions_() {
  var props = PropertiesService.getScriptProperties();
  try {
    var data = api_('options', null, 'get');
    var projectMap = {};
    data.projects.forEach(function (p) { projectMap[p.name] = p.id; });
    props.setProperty('PROJECT_MAP', JSON.stringify(projectMap));
    var listing = data.listing || {};
    return {
      projectNames: data.projects.map(function (p) { return p.name; }),
      types: (listing.categories || []).map(function (c) { return c.label; }).filter(Boolean).length
        ? listing.categories.map(function (c) { return c.label; }) : FALLBACK.types,
      unitTypes: listing.unitTypes || FALLBACK.unitTypes,
      furniture: listing.furniture || FALLBACK.furniture,
      directions: listing.directions || FALLBACK.directions
    };
  } catch (err) {
    Logger.log('Không lấy được danh sách từ web, dùng danh sách dự phòng: ' + err);
    return FALLBACK;
  }
}

function refreshOptions() {
  var form = getForm_();
  if (!form) return;
  applyOptions_(form, SpreadsheetApp.openById(CONFIG.SHEET_ID), fetchOptions_());
}

function applyOptions_(form, ss, options) {
  form.getItems().forEach(function (item) {
    var title = item.getTitle();
    if (title === Q.PROJECT && item.getType() === FormApp.ItemType.LIST) item.asListItem().setChoiceValues(options.projectNames);
    if (title === Q.UNIT && item.getType() === FormApp.ItemType.LIST) item.asListItem().setChoiceValues(options.unitTypes);
    if (title === Q.TYPE && item.getType() === FormApp.ItemType.MULTIPLE_CHOICE) item.asMultipleChoiceItem().setChoiceValues(options.types);
  });
  var sheet = ss.getSheetByName(CONFIG.SOURCE_SHEET);
  if (sheet) {
    sheet.getRange(2, S.PROJECT, Math.max(sheet.getMaxRows() - 1, 1), 1).setDataValidation(
      SpreadsheetApp.newDataValidation().requireValueInList(options.projectNames, true).setAllowInvalid(true).build()
    );
  }
}

// ───────────────────────────── Nhận Form ký gửi ─────────────────────────────

function onConsignFormSubmit(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var named = (e && e.namedValues) || {};
    var get = function (title) { return ((named[title] || [''])[0] || '').toString().trim(); };
    var sheet = ensureSheets_(SpreadsheetApp.openById(CONFIG.SHEET_ID)).source;
    var id = nextId_('NEXT_ID', 'BDS-');
    var images = extractLinks_(get(Q.IMAGES) + '\n' + get(Q.IMAGE_LINKS));
    var direction = get(Q.DIRECTION) === 'Chưa rõ' ? '' : get(Q.DIRECTION);

    var row = new Array(SOURCE_HEADERS.length).fill('');
    row[S.ID - 1] = id;
    row[S.SUBMITTED - 1] = new Date();
    row[S.STATUS - 1] = STATUS.PENDING;
    row[S.TYPE - 1] = get(Q.TYPE);
    row[S.PROJECT - 1] = get(Q.PROJECT);
    row[S.FLOOR - 1] = get(Q.FLOOR);
    row[S.UNIT_CODE - 1] = asText_(get(Q.UNIT_CODE));
    row[S.UNIT - 1] = get(Q.UNIT);
    row[S.AREA - 1] = parseAmount_(get(Q.AREA), false) || get(Q.AREA);
    row[S.PRICE - 1] = parseAmount_(get(Q.PRICE), true) || '';
    row[S.PRICE_RAW - 1] = get(Q.PRICE);
    row[S.FURNITURE - 1] = get(Q.FURNITURE);
    row[S.DIRECTION - 1] = direction;
    row[S.LEGAL - 1] = get(Q.LEGAL);
    row[S.TITLE - 1] = get(Q.TITLE);
    row[S.DETAIL - 1] = get(Q.DETAIL);
    row[S.IMAGES - 1] = images.join('\n');
    row[S.OWNER - 1] = get(Q.OWNER);
    row[S.OWNER_PHONE - 1] = asText_(get(Q.OWNER_PHONE));
    row[S.OWNER_EMAIL - 1] = get(Q.OWNER_EMAIL);
    row[S.ROLE - 1] = get(Q.ROLE);
    row[S.CONTACT_TIME - 1] = get(Q.CONTACT_TIME);
    row[S.SOURCE - 1] = 'Form ký gửi';
    sheet.appendRow(row);
    var rowIndex = sheet.getLastRow();
    sheet.getRange(rowIndex, S.SUBMITTED).setNumberFormat('dd/MM/yyyy HH:mm');
    sheet.getRange(rowIndex, S.PRICE).setNumberFormat('#,##0');
    if (!row[S.PRICE - 1]) sheet.getRange(rowIndex, S.REVIEW_NOTE).setValue('Chưa đọc được giá, nhập số vào cột Giá (đồng).');
    sendConsignEmail_(sheet, rowIndex, row, images.length);
  } finally {
    lock.releaseLock();
  }
}

function sendConsignEmail_(sheet, rowIndex, row, imageCount) {
  var link = sheet.getParent().getUrl() + '#gid=' + sheet.getSheetId() + '&range=A' + rowIndex;
  var lines = [
    ['Mã', row[S.ID - 1]], ['Hình thức', row[S.TYPE - 1]], ['Dự án', row[S.PROJECT - 1]], ['Tòa / tầng', row[S.FLOOR - 1]],
    ['Loại căn', row[S.UNIT - 1]], ['Diện tích', row[S.AREA - 1] + ' m²'], ['Giá', row[S.PRICE_RAW - 1]],
    ['Nội thất', row[S.FURNITURE - 1]], ['Ảnh', imageCount + ' ảnh'],
    ['Liên hệ', row[S.OWNER - 1] + ' – ' + plain_(row[S.OWNER_PHONE - 1]) + ' (' + row[S.ROLE - 1] + ')']
  ];
  sendTableEmail_(
    '[Cẩm nang] Ký gửi mới chờ duyệt: ' + row[S.TYPE - 1] + ' ' + row[S.UNIT - 1] + ' – ' + row[S.PROJECT - 1],
    'Có căn hộ mới ký gửi trên Cẩm nang Masterise, đang chờ bạn duyệt.',
    lines, link, 'Mở dòng để duyệt', 'Sửa tiêu đề, giá, mô tả nếu cần rồi đổi cột <b>Trạng thái</b> thành <b>OK</b> để đăng lên web.'
  );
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
      var newId = nextId_('NEXT_ID', 'BDS-');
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

function pullLeads() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;
  try {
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
  } finally {
    lock.releaseLock();
  }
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

function sendTableEmail_(subject, intro, lines, link, buttonLabel, footer) {
  var table = lines.map(function (line) {
    return '<tr><td style="padding:4px 12px 4px 0;color:#666">' + escape_(line[0]) + '</td><td style="padding:4px 0"><b>' +
      escape_(line[1] || '—') + '</b></td></tr>';
  }).join('');
  MailApp.sendEmail({
    to: CONFIG.NOTIFY_EMAIL,
    subject: subject,
    htmlBody: '<div style="font-family:Arial,sans-serif;font-size:14px"><p>' + intro + '</p><table>' + table + '</table>' +
      '<p style="margin-top:16px"><a href="' + link + '" style="background:#0b3b60;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">' +
      buttonLabel + '</a></p><p style="color:#666">' + footer + '</p></div>',
    name: 'Cẩm nang Masterise'
  });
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
