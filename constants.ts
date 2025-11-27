
import { Student, Task } from './types';

export const DEFAULT_STUDENTS: Student[] = [
  { id: 1, name: "권소이" }, { id: 2, name: "김강민" }, { id: 3, name: "김경우" }, { id: 4, name: "김송은" }, { id: 5, name: "김아연" },
  { id: 6, name: "김유은" }, { id: 7, name: "김윤우" }, { id: 8, name: "김주원" }, { id: 9, name: "김태인" }, { id: 10, name: "문선우" },
  { id: 11, name: "문지윤" }, { id: 12, name: "박규림" }, { id: 13, name: "박서은" }, { id: 14, name: "박주아" }, { id: 15, name: "사공가인" },
  { id: 16, name: "신효림" }, { id: 17, name: "아즈자르갈" }, { id: 18, name: "우주연" }, { id: 19, name: "이다겸" }, { id: 20, name: "이서현" },
  { id: 21, name: "이재영" }, { id: 22, name: "이채아" }, { id: 23, name: "이현승" }, { id: 24, name: "조세현" }, { id: 25, name: "하석민" }
];

export const DEFAULT_TASKS: Task[] = [
  { id: 't-read', label: '오늘 독서', icon: '📚' },
];

export const GOOGLE_SCRIPT_TEMPLATE = `
// =======================================================
// [중요] 구글 시트 출석부형 완벽 동기화 스크립트 (최종)
// =======================================================
// 1. 코드를 복사해서 Apps Script에 붙여넣으세요.
// 2. [배포] -> [새 배포] -> [웹 앱] 선택
// 3. 권한: '모든 사용자' (필수!)
// =======================================================

function doGet(e) {
  return ContentService.createTextOutput("연동 성공!").setMimeType(ContentService.MimeType.TEXT);
}

// 날짜에서 숫자만 추출 (예: 2025. 11. 27. -> 20251127)
function toYmd(val) {
  if (!val) return "";
  var s = String(val);
  return s.replace(/\\D/g, "");
}

// 날짜를 YYYY-MM-DD 형식으로 변환 (앱 전송용)
function normalizeDateStr(val) {
  var ymd = toYmd(val);
  if (ymd.length === 8) {
    return ymd.substring(0,4) + "-" + ymd.substring(4,6) + "-" + ymd.substring(6,8);
  }
  return String(val); // 변환 실패 시 원본 반환
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.tryLock(10000); 
  
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheetName = "제출"; 
    var configSheetName = "설정";
    
    var sheet = ss.getSheetByName(sheetName);
    var data = JSON.parse(e.postData.contents);
    
    // --- [CONFIG] 설정 저장하기 ---
    if (data.action === "SAVE_CONFIG") {
      var configSheet = ss.getSheetByName(configSheetName);
      if (!configSheet) {
        configSheet = ss.insertSheet(configSheetName);
        configSheet.getRange("A1").setValue("App Config JSON (Do not edit manually)");
      }
      configSheet.getRange("B1").setValue(JSON.stringify(data.config));
      return ContentService.createTextOutput(JSON.stringify({"result":"success"})).setMimeType(ContentService.MimeType.JSON);
    }
    
    // --- [CONFIG] 설정 불러오기 ---
    if (data.action === "LOAD_CONFIG") {
      var configSheet = ss.getSheetByName(configSheetName);
      if (!configSheet) {
        return ContentService.createTextOutput(JSON.stringify({"result":"empty"})).setMimeType(ContentService.MimeType.JSON);
      }
      var configJson = configSheet.getRange("B1").getValue();
      if (!configJson) {
        return ContentService.createTextOutput(JSON.stringify({"result":"empty"})).setMimeType(ContentService.MimeType.JSON);
      }
      return ContentService.createTextOutput(JSON.stringify({"result":"success", "config": JSON.parse(configJson)})).setMimeType(ContentService.MimeType.JSON);
    }

    // --- [FETCH] 데이터 가져오기 (동기화) ---
    if (data.action === "FETCH_DATA") {
      if (!sheet) return ContentService.createTextOutput(JSON.stringify({"result":"success", "data": []})).setMimeType(ContentService.MimeType.JSON);
      
      var lastRow = sheet.getLastRow();
      var lastCol = sheet.getLastColumn();
      
      if (lastRow < 3 || lastCol < 3) {
         return ContentService.createTextOutput(JSON.stringify({"result":"success", "data": []})).setMimeType(ContentService.MimeType.JSON);
      }
      
      // 헤더 정보 읽기
      var dates = sheet.getRange(1, 3, 1, lastCol - 2).getDisplayValues()[0];
      var tasks = sheet.getRange(2, 3, 1, lastCol - 2).getDisplayValues()[0];
      var studentNames = sheet.getRange(3, 2, lastRow - 2, 1).getDisplayValues().flat();
      var checkData = sheet.getRange(3, 3, lastRow - 2, lastCol - 2).getDisplayValues();
      
      var submissions = [];
      
      for (var r = 0; r < checkData.length; r++) {
        var sName = studentNames[r];
        if (!sName) continue;
        
        for (var c = 0; c < checkData[r].length; c++) {
           if (checkData[r][c] && checkData[r][c].includes("⭕")) {
             // 중요: 날짜를 표준 형식(YYYY-MM-DD)으로 변환해서 보냄
             submissions.push({
               studentName: sName,
               taskLabel: tasks[c],
               date: normalizeDateStr(dates[c]) 
             });
           }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({"result":"success", "data": submissions})).setMimeType(ContentService.MimeType.JSON);
    }

    // --- [SYNC/RESET] 명단 동기화 ---
    if (data.action === "RESET_SHEET" || data.action === "SYNC_ROSTER") {
      if (!sheet) {
        sheet = ss.insertSheet(sheetName);
      } else if (data.action === "RESET_SHEET") {
        sheet.clear(); 
      }
      
      if (sheet.getLastRow() < 2) {
        setupSheetHeader(sheet);
      }
      
      var students = data.students || []; 
      var maxId = 0;
      for (var k = 0; k < students.length; k++) {
        var sid = Number(students[k].id);
        if (sid > maxId) maxId = sid;
      }
      
      var lastRow = sheet.getLastRow();
      if (lastRow >= 3) {
        sheet.getRange(3, 1, lastRow - 2, 2).clearContent();
      }
      
      if (maxId > 0) {
        for (var i = 1; i <= maxId; i++) {
          var targetRow = i + 2; 
          var sName = "";
          for (var k = 0; k < students.length; k++) {
            if (String(students[k].id) == String(i)) {
              sName = students[k].name;
              break;
            }
          }
          sheet.getRange(targetRow, 1).setValue(i).setHorizontalAlignment("center").setVerticalAlignment("middle");
          sheet.getRange(targetRow, 2).setValue(sName).setHorizontalAlignment("center").setVerticalAlignment("middle").setFontWeight("bold");
        }
      }
      return ContentService.createTextOutput(JSON.stringify({"result":"success", "message": "Roster synced"})).setMimeType(ContentService.MimeType.JSON);
    }

    // --- [DELETE] 개별 기록 삭제 ---
    if (data.action === "DELETE_LOG") {
       if (!sheet) return ContentService.createTextOutput(JSON.stringify({"result":"error", "message": "Sheet not found"})).setMimeType(ContentService.MimeType.JSON);
       
       var targetDateYmd = toYmd(data.date);
       var targetTask = String(data.task).trim();
       var targetName = data.studentName;
       
       var lastCol = sheet.getLastColumn();
       var targetCol = -1;
       
       if (lastCol >= 3) {
         var headerDates = sheet.getRange(1, 3, 1, lastCol - 2).getDisplayValues()[0];
         var headerTasks = sheet.getRange(2, 3, 1, lastCol - 2).getDisplayValues()[0];
         
         for (var i = 0; i < headerDates.length; i++) {
           if (toYmd(headerDates[i]) == targetDateYmd && String(headerTasks[i]).trim() == targetTask) {
             targetCol = i + 3;
             break;
           }
         }
       }
       
       var targetRow = -1;
       var lastRow = sheet.getLastRow();
       if (lastRow >= 3) {
         var studentNames = sheet.getRange(3, 2, lastRow - 2, 1).getDisplayValues().flat();
         for (var i = 0; i < studentNames.length; i++) {
           if (studentNames[i] == targetName) {
             targetRow = i + 3;
             break;
           }
         }
       }
       
       if (targetCol !== -1 && targetRow !== -1) {
         sheet.getRange(targetRow, targetCol).clearContent();
         return ContentService.createTextOutput(JSON.stringify({"result":"success"})).setMimeType(ContentService.MimeType.JSON);
       } else {
         return ContentService.createTextOutput(JSON.stringify({"result":"success", "message": "Nothing to delete"})).setMimeType(ContentService.MimeType.JSON);
       }
    }
    
    // --- [SUBMIT] 제출 기록 생성 ---
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
      setupSheetHeader(sheet);
    }
    
    var studentId = data.studentId ? String(data.studentId) : "";
    var studentName = data.studentName;
    var task = String(data.taskLabel).trim(); // 공백 제거
    
    // 날짜 처리 (YYYYMMDD 숫자만 비교)
    var now = new Date();
    var dateStr = Utilities.formatDate(now, "Asia/Seoul", "yyyy-MM-dd");
    var dateYmd = toYmd(dateStr);
    
    var lastCol = sheet.getLastColumn();
    var targetCol = -1;
    
    // 기존 열 찾기 (점, 하이픈, 공백 무시하고 비교)
    if (lastCol >= 3) {
      var headerDates = sheet.getRange(1, 3, 1, lastCol - 2).getDisplayValues()[0];
      var headerTasks = sheet.getRange(2, 3, 1, lastCol - 2).getDisplayValues()[0];
      
      for (var i = 0; i < headerDates.length; i++) {
        var hDate = toYmd(headerDates[i]);
        var hTask = String(headerTasks[i]).trim();
        
        if (hDate == dateYmd && hTask == task) {
          targetCol = i + 3;
          break;
        }
      }
    }
    
    // 없으면 새 열 생성
    if (targetCol === -1) {
      targetCol = (lastCol < 3 ? 3 : lastCol + 1);
      sheet.getRange(1, targetCol).setValue(dateStr).setHorizontalAlignment("center").setVerticalAlignment("middle").setFontWeight("bold").setBackground("#F3F4F6");
      sheet.getRange(2, targetCol).setValue(task).setHorizontalAlignment("center").setVerticalAlignment("middle").setFontWeight("bold").setBackground("#F3F4F6");
      sheet.setColumnWidth(targetCol, 100);
    }
    
    // 학생 행 찾기 및 복구
    var rowIndex = -1;
    if (studentId && !isNaN(studentId)) {
      var idNum = Number(studentId);
      if (idNum >= 1) {
        rowIndex = idNum + 2;
        var idCell = sheet.getRange(rowIndex, 1);
        var nameCell = sheet.getRange(rowIndex, 2);
        // 혹시 이름이나 번호가 지워졌으면 복구
        if (idCell.getValue() === "" || nameCell.getValue() === "") {
           idCell.setValue(idNum).setHorizontalAlignment("center").setVerticalAlignment("middle");
           nameCell.setValue(studentName).setHorizontalAlignment("center").setVerticalAlignment("middle").setFontWeight("bold");
        }
      }
    }
    
    if (rowIndex !== -1) {
      sheet.getRange(rowIndex, targetCol).setValue("⭕").setHorizontalAlignment("center").setVerticalAlignment("middle");
    }
    
    return ContentService.createTextOutput(JSON.stringify({"result":"success"})).setMimeType(ContentService.MimeType.JSON);
    
  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({"result":"error", "message": error.toString()})).setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}

function setupSheetHeader(sheet) {
  sheet.getRange("A1").setValue("번호");
  sheet.getRange("A1:A2").merge().setVerticalAlignment("middle").setHorizontalAlignment("center").setFontWeight("bold").setBackground("#E0E7FF");
  sheet.getRange("B1").setValue("이름");
  sheet.getRange("B1:B2").merge().setVerticalAlignment("middle").setHorizontalAlignment("center").setFontWeight("bold").setBackground("#E0E7FF");
  sheet.setFrozenColumns(2);
  sheet.setFrozenRows(2);
}
`;
