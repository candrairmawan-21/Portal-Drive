// =========================================================================
// KONFIGURASI
// =========================================================================

var TF_FORM_SHEET = "TF Responses";
var TF_LOG_SHEET = "TF Log";

var TF_RETENTION_DAYS = 7;


// =========================================================================
// FLOW 1: OTOMATIS KIRIM EMAIL & LAMPIRAN
// =========================================================================

function kirimEmailTF_(row) {

  try {

    var sheet =
      SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(TF_FORM_SHEET);


    // -----------------------------------------------------------------------
    // Pastikan ArrayFormula selesai
    // -----------------------------------------------------------------------

    SpreadsheetApp.flush();


    // -----------------------------------------------------------------------
    // AMBIL DATA FORM
    // -----------------------------------------------------------------------

    var rowData =
      sheet.getRange(row, 1, 1, 16).getValues()[0];


    // -----------------------------------------------------------------------
    // PEMETAAN FORM
    // -----------------------------------------------------------------------

    var timestamp        = rowData[0]; // A
    var emailAddress     = rowData[1]; // B
    var storeCodeSender  = rowData[2]; // C
    var storeCodeReceive = rowData[3]; // D
    var uploadFile       = rowData[4]; // E
    var tanggalTugasan   = rowData[5]; // F
    var storeNameSender  = rowData[6]; // G
    var storeNameReceive = rowData[7]; // H


    // =========================================================================
    // CARI EMAIL STORE, ABM DAN BM DARI DATABASE
    // =========================================================================

    var ss = SpreadsheetApp.openById(SPREADSHEET_ID);

    var databaseSheet =
      ss.getSheetByName(DATABASE_SHEET_NAME);


    if (!databaseSheet) {

      throw new Error(
        'Sheet "Database" tidak ditemukan.'
      );

    }


    var databaseLastRow =
      databaseSheet.getLastRow();


    if (databaseLastRow < 2) {

      throw new Error(
        'Sheet "Database" belum memiliki data.'
      );

    }


    var databaseData =
      databaseSheet
        .getRange(
          2,
          1,
          databaseLastRow - 1,
          7
        )
        .getValues();


    var emailToko = "";
    var emailABM = "";
    var emailBM = "";

    var namaABM = "";
    var namaBM = "";


    var kodeStoreForm =
      storeCodeSender
        ? storeCodeSender
            .toString()
            .trim()
            .toUpperCase()
        : "";


    // -----------------------------------------------------------------------
// SEARCH DATABASE
// -----------------------------------------------------------------------

for (var i = 0; i < databaseData.length; i++) {

  var kodeStoreDatabase =
    databaseData[i][0]
      ? databaseData[i][0]
          .toString()
          .trim()
          .toUpperCase()
      : "";

  if (kodeStoreDatabase === kodeStoreForm) {

    // A = Store Code
    // B = Store Name
    // C = Email Toko
    // D = Email ABM
    // E = Email BM
    // F = Nama ABM
    // G = Nama BM

    emailToko =
      databaseData[i][2]
        ? databaseData[i][2].toString().trim()
        : "";

    emailABM =
      databaseData[i][3]
        ? databaseData[i][3].toString().trim()
        : "";

    emailBM =
      databaseData[i][4]
        ? databaseData[i][4].toString().trim()
        : "";

    namaABM =
      databaseData[i][5]
        ? databaseData[i][5].toString().trim()
        : "";

    namaBM =
      databaseData[i][6]
        ? databaseData[i][6].toString().trim()
        : "";

    break;
  }
}


    // =========================================================================
    // MEMBUAT LIST CC
    // =========================================================================

    var ccEmails = [];


    if (
      emailToko &&
      emailToko.indexOf("@") !== -1
    ) {

      ccEmails.push(emailToko);

    }


    if (
      emailABM &&
      emailABM.indexOf("@") !== -1
    ) {

      ccEmails.push(emailABM);

    }


    if (
      emailBM &&
      emailBM.indexOf("@") !== -1
    ) {

      ccEmails.push(emailBM);

    }


    // -----------------------------------------------------------------------
    // HAPUS EMAIL DUPLIKAT
    // -----------------------------------------------------------------------

    ccEmails =
      ccEmails.filter(function(email, index, array) {

        return array.indexOf(email) === index;

      });


    // =========================================================================
    // EMAIL UTAMA
    // =========================================================================

    var emailSaya =
      Session.getEffectiveUser().getEmail();


    // =========================================================================
    // SUBJECT
    // =========================================================================

    var subject =
      "Pengajuan " +
      storeCodeSender +
      " " +
      storeNameSender +
      " TF " +
      storeCodeReceive +
      " " +
      storeNameReceive +
      " " +
      tanggalTugasan;


    // =========================================================================
    // BODY
    // =========================================================================

    var body =
      "Dear PIC\n\n" +

      "Herewith, I attach the transfer file : " +
      storeCodeSender +
      " " +
      storeNameSender +
      " TF " +
      storeCodeReceive +
      " " +
      storeNameReceive +
      " " +
      tanggalTugasan +
      "\n" +

      "Note : received without any damage\n\n" +

      "Please help for stock adjustment.\n\n" +

      "Thank you\n\n" +

      "Link Cadangan: " +
      uploadFile +
      "\n\n" +

      "Link responses: " +
      "https://docs.google.com/spreadsheets/d/17Zl4Pekc4OhtfBwtdGX8FetPtzfXwKL4qPNVuFJy9ps/edit?gid=170263609#gid=170263609";


    // =========================================================================
    // MAIL OPTIONS
    // =========================================================================

    var mailOptions = {

      to: emailSaya,

      subject: subject,

      body: body,

      name: "Inventory Dept (No-Reply)",

      attachments: []

    };


    if (ccEmails.length > 0) {

      mailOptions.cc =
        ccEmails.join(",");

    }


    // =========================================================================
    // FILE ATTACHMENT
    // =========================================================================

    var fileId = "";

    var fileName = "";

    var attachmentStatus = "Tidak ada attachment";


    if (
      uploadFile &&
      uploadFile.toString().trim() !== ""
    ) {

      try {

        var fileIdMatch =
          uploadFile.match(/[-\w]{25,}/);


        if (fileIdMatch) {

          fileId =
            fileIdMatch[0];


          var fileBerbak =
            DriveApp.getFileById(fileId);


          fileName =
            fileBerbak.getName();


          mailOptions.attachments.push(
            fileBerbak.getBlob()
          );


          attachmentStatus =
            "Attachment berhasil";

        }

      } catch (err) {

        attachmentStatus =
          "Attachment gagal: " +
          err.message;


        mailOptions.body +=
          "\n\n⚠️ Sistem gagal melampirkan berkas secara langsung." +
          "\nSilakan gunakan Link Cadangan di atas." +
          "\nError: " +
          err.message;

      }

    }


    // =========================================================================
    // KIRIM EMAIL
    // =========================================================================

    MailApp.sendEmail(mailOptions);


    // =========================================================================
    // LOG BERHASIL
    // =========================================================================

    tulisLog({

      waktu: new Date(),

      status: "SUCCESS",

      storeCode: storeCodeSender,

      storeName: storeNameSender,

      storeReceive: storeCodeReceive,

      tanggalTugasan: tanggalTugasan,

      emailTo: emailSaya,

      emailToko: emailToko,

      emailABM: emailABM,

      emailBM: emailBM,

      namaABM: namaABM,

      namaBM: namaBM,

      cc: ccEmails.join(", "),

      fileName: fileName,

      fileId: fileId,

      attachmentStatus: attachmentStatus,

      message: "Email berhasil dikirim"

    });


    Logger.log(
      "EMAIL BERHASIL DIKIRIM | " +
      storeCodeSender +
      " | CC: " +
      ccEmails.join(", ")
    );


  } catch (error) {

    // =========================================================================
    // LOG ERROR
    // =========================================================================

    tulisLog({

      waktu: new Date(),

      status: "ERROR",

      storeCode: "",

      storeName: "",

      storeReceive: "",

      tanggalTugasan: "",

      emailTo: "",

      emailToko: "",

      emailABM: "",

      emailBM: "",

      namaABM: "",

      namaBM: "",

      cc: "",

      fileName: "",

      fileId: "",

      attachmentStatus: "",

      message: error.message

    });


    Logger.log(
      "ERROR kirimEmailTF_: " +
      error.message
    );


    throw error;

  }

}


// =========================================================================
// FUNCTION: TULIS LOG
// =========================================================================

function tulisLog(data) {

  var ss =
    SpreadsheetApp.openById(SPREADSHEET_ID);


  var logSheet =
    ss.getSheetByName(TF_LOG_SHEET);


  // -----------------------------------------------------------------------
  // Jika sheet Log belum ada, otomatis dibuat
  // -----------------------------------------------------------------------

  if (!logSheet) {

    logSheet =
      ss.insertSheet(TF_LOG_SHEET);


    logSheet.appendRow([

      "Timestamp",
      "Status",
      "Store Code",
      "Store Name",
      "Store Receive",
      "Tanggal Tugasan",
      "Email To",
      "Email Toko",
      "Email ABM",
      "Email BM",
      "Nama ABM",
      "Nama BM",
      "CC",
      "File Name",
      "File ID",
      "Attachment Status",
      "Message"

    ]);

  }


  // -----------------------------------------------------------------------
  // Masukkan data log
  // -----------------------------------------------------------------------

  logSheet.appendRow([

    data.waktu,
    data.status,
    data.storeCode,
    data.storeName,
    data.storeReceive,
    data.tanggalTugasan,
    data.emailTo,
    data.emailToko,
    data.emailABM,
    data.emailBM,
    data.namaABM,
    data.namaBM,
    data.cc,
    data.fileName,
    data.fileId,
    data.attachmentStatus,
    data.message

  ]);

}


// =========================================================================
// FLOW 2: AUTO DELETE DATA FORM
// Status DONE & usia > 7 hari
// =========================================================================

function autoDeleteOldRows() {

  var ss =
    SpreadsheetApp.openById(SPREADSHEET_ID);


  var sheet =
    ss.getSheetByName(TF_FORM_SHEET);


  if (!sheet) return;


  var lastRow =
    sheet.getLastRow();


  if (lastRow < 2) return;


  var range =
    sheet.getRange(
      2,
      1,
      lastRow - 1,
      10
    );


  var values =
    range.getValues();


  var batasWaktu =
    new Date(
      new Date().getTime() -
      (
        TF_RETENTION_DAYS *
        24 *
        60 *
        60 *
        1000
      )
    );


  for (
    var i = values.length - 1;
    i >= 0;
    i--
  ) {

    var timestampStr =
      values[i][0];


    var statusStr =
      values[i][9];


    if (
      statusStr &&
      statusStr
        .toString()
        .toLowerCase()
        .trim() === "done"
    ) {

      var tanggalData =
        new Date(timestampStr);


      if (
        !isNaN(tanggalData.getTime()) &&
        tanggalData < batasWaktu
      ) {

        if (i > 0) sheet.deleteRow(i + 2); // baris 2 = ARRAYFORMULA

      }

    }

  }

}


// =========================================================================
// FLOW 3: AUTO DELETE LOG > 7 HARI
// =========================================================================

function autoDeleteOldLogs() {

  var ss =
    SpreadsheetApp.openById(SPREADSHEET_ID);


  var logSheet =
    ss.getSheetByName(TF_LOG_SHEET);


  if (!logSheet) return;


  var lastRow =
    logSheet.getLastRow();


  // Hanya header
  if (lastRow < 2) return;


  var values =
    logSheet
      .getRange(
        2,
        1,
        lastRow - 1,
        17
      )
      .getValues();


  var batasWaktu =
    new Date(
      new Date().getTime() -
      (
        TF_RETENTION_DAYS *
        24 *
        60 *
        60 *
        1000
      )
    );


  // Hapus dari bawah agar posisi row tidak berubah
  for (
    var i = values.length - 1;
    i >= 0;
    i--
  ) {

    var tanggalLog =
      new Date(values[i][0]);


    if (
      !isNaN(tanggalLog.getTime()) &&
      tanggalLog < batasWaktu
    ) {

      logSheet.deleteRow(i + 2);

    }

  }


  Logger.log(
    "Auto delete Log selesai."
  );

}


// =========================================================================
// FLOW 4: AUTO DELETE FILE GOOGLE DRIVE > 7 HARI
// =========================================================================
//
// Hanya file yang tercatat di sheet "Log" yang akan diproses.
// File yang tidak tercatat di Log TIDAK akan disentuh.
//
// File akan dipindahkan ke Trash, bukan dihapus permanen.
// =========================================================================

function autoDeleteOldDriveFiles() {

  var ss =
    SpreadsheetApp.openById(SPREADSHEET_ID);


  var logSheet =
    ss.getSheetByName(TF_LOG_SHEET);


  if (!logSheet) {

    Logger.log(
      'Sheet "Log" tidak ditemukan.'
    );

    return;

  }


  var lastRow =
    logSheet.getLastRow();


  if (lastRow < 2) return;


  var values =
    logSheet
      .getRange(
        2,
        1,
        lastRow - 1,
        17
      )
      .getValues();


  var batasWaktu =
    new Date(
      new Date().getTime() -
      (
        TF_RETENTION_DAYS *
        24 *
        60 *
        60 *
        1000
      )
    );


  var jumlahFileDihapus = 0;


  // -----------------------------------------------------------------------
  // Loop Log dari bawah
  // -----------------------------------------------------------------------

  for (var i = 0; i < values.length; i++) {

    var tanggalLog =
      new Date(values[i][0]);


    var status =
      values[i][1];


    var fileId =
      values[i][14];


    // ---------------------------------------------------------------------
    // Hanya proses file yang:
    // 1. Ada File ID
    // 2. Email sukses
    // 3. Log > 7 hari
    // ---------------------------------------------------------------------

    if (
      fileId &&
      status === "SUCCESS" &&
      !isNaN(tanggalLog.getTime()) &&
      tanggalLog < batasWaktu
    ) {

      try {

        var file =
          DriveApp.getFileById(
            fileId.toString().trim()
          );


        // -----------------------------------------------------------------
        // Pastikan file belum berada di Trash
        // -----------------------------------------------------------------

        if (!file.isTrashed()) {

          file.setTrashed(true);

          jumlahFileDihapus++;

          Logger.log(
            "File dipindahkan ke Trash: " +
            file.getName() +
            " | " +
            fileId
          );

        }


      } catch (err) {

        Logger.log(
          "Gagal menghapus file " +
          fileId +
          " : " +
          err.message
        );

      }

    }

  }


  Logger.log(
    "Auto delete Drive selesai. " +
    "Jumlah file dipindahkan ke Trash: " +
    jumlahFileDihapus
  );

}


// =========================================================================
// FLOW 5: MAINTENANCE HARIAN
// =========================================================================
//
// Fungsi ini menjalankan semua proses maintenance:
// 1. Delete data Form DONE > 7 hari
// 2. Delete Log > 7 hari
// 3. Delete file Drive yang tercatat di Log > 7 hari
//
// Cukup buat 1 trigger untuk fungsi ini.
// =========================================================================

function dailyMaintenance() {

  Logger.log(
    "========== DAILY MAINTENANCE START =========="
  );


  // 1. Hapus data Form lama
  autoDeleteOldRows();


  // 2. Hapus file Drive lama
  autoDeleteOldDriveFiles();


  // 3. Hapus Log lama
  autoDeleteOldLogs();


  Logger.log(
    "========== DAILY MAINTENANCE FINISH =========="
  );

}