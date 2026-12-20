// ==================== 全域常數與系統設定 ==================== // 區塊標題：宣告存檔鍵名與離線計算上限
const STORAGE_KEY = "eucalyptus_koala_gif_v3"; // 本機儲存鍵名，保存養成數值與離開時間
const MAX_OFFLINE_SEC = 8 * 60 * 60; // 離線進度最多計算 8 小時（28800 秒）
const MUSIC_FILE = "Aves - Joy Ride.mp3";
const ACTIVITY_BACKGROUND_FILES = {
  play: "背景1.png",
  study: "背景2.png",
  sleep: "背景3.png"
};
const LOW_NEED_THRESHOLD = 10; // 需求低於此百分比時啟動生氣提醒
const ANGER_INTERVAL_SEC = 60; // 低需求時每分鐘插入一次生氣提醒
const ANGER_DURATION_SEC = 5; // 每次生氣提醒持續時間
const MAX_ANGER_INTERRUPTS = 3; // 每次需求過低最多提醒三次

// ==================== 核心數值與角色狀態變數 ==================== // 區塊標題：宣告數值、活動計時與狀態變數
let hunger = 78; // 飽食度（0~100）
let energy = 64; // 體力（0~100）
let mood = 92; // 心情（0~100）
let toiletNeed = 15; // 廁所需求（0~100）
let expPoints = 0; // 讀書累積經驗值
let foodSnack = 2; // 飼料數量（完成讀書可獲得）

let state = "idle"; // 目前狀態：idle(待機/搖擺)、study(讀書)、eating(吃飽)、toilet(廁所)、play(出去玩)、sleep(睡覺)、angry(生氣)
let isSleeping = false; // 是否處於睡覺狀態（睡覺需手動按「起床」才結束）
let activityRemainingSec = 0; // 固定時長活動的剩餘秒數
let activityTotalSec = 0; // 固定時長活動的總秒數
let angerInterruptions = 0; // 本次需求過低已生氣提醒次數
let angerInterruptionRemainingSec = 0; // 生氣提醒剩餘秒數
let secondsUntilNextAnger = ANGER_INTERVAL_SEC; // 下次生氣提醒倒數
let interruptedState = "idle"; // 生氣前正在進行的動作
let pendingHungerAfterStudy = false; // 標記讀書後是否進入飢餓提示
let statusBubbleText = "讀完書肚子餓了，快去餵食吧！"; // 中央氣泡提示文字

let lastFrameTimeMs = 0; // 記錄上一幀的毫秒時間戳記
let saveAccumulatorSec = 0; // 累計秒數以定期存檔
let lastInputMs = 0; // 防止 touchStarted 與 mousePressed 同一拍重複觸發
let backgroundMusic;
let musicStartPending = false;

// ==================== 你的 1/ 資料夾 GIF 素材變數 ==================== // 區塊標題：設定你的 GIF 檔名與 DOM 顯示元素
const GIF_FILES = { // 對應專案中 1/ 資料夾內的 GIF 檔名
  idle: "1/搖擺.gif", // 待機搖擺動畫
  angry: "1/生氣.gif", // 生氣動畫
  study: "1/讀書.gif", // 讀書動畫
  eating: "1/吃飽.gif", // 吃飽動畫
  toilet: "1/廁所.gif", // 廁所動畫
  play: "1/開心.gif", // 出去玩開心動畫
  hungry: "1/生氣.gif", // 飢餓備援路徑
  sleep: "1/睡覺.gif" // 睡覺動畫
};

let koalaImgEl = null; // 用於顯示 GIF 動態影格的 HTML <img> 元素
let activityBackgroundImgEl = null;
let isActivityBackgroundVisible = false;
let activeBackgroundPath = "";
let activeGifPath = ""; // 記錄目前正在顯示的 GIF 路徑，避免重複載入閃爍

// ==================== 手機版面比例與按鈕座標變數 ==================== // 區塊標題：宣告手機版面縮放與按鈕區域
const BASE_W = 390; // 手機畫面基準寬度（px）
const BASE_H = 844; // 手機畫面基準高度（px）
let scaleRatio = 1; // 依視窗大小計算的等比縮放倍率
let offsetX = 0; // 手機畫面水平置中偏移量
let offsetY = 0; // 手機畫面垂直置中偏移量

let actionButtons = []; // 底部 5 顆功能按鈕陣列
let cancelBtnRect = null; // 「✕ 取消活動」按鈕區域
let stageBox = { x: 75, y: 312, w: 240, h: 240 }; // 中央 240x240 GIF 展示舞台區域

// ==================== p5.js 初始化與視窗縮放 ==================== // 區塊標題：setup 與 windowResized
function preload() {
  backgroundMusic = loadSound(MUSIC_FILE, undefined, (error) => {
    console.error("背景音樂載入失敗：", error);
  });
}

function setup() { // 初始化畫布、GIF 顯示元件、存檔與版面
  const cnv = createCanvas(windowWidth, windowHeight); // 建立滿版畫布
  cnv.style("touch-action", "none"); // 避免手機點按畫布時被瀏覽器手勢吃掉
  pixelDensity(min(window.devicePixelRatio || 2, 3)); // 啟用高 DPI 提升清晰度
  textFont("PingFang TC, Noto Sans TC, Microsoft JhengHei, sans-serif"); // 設定中文字體

  initActivityBackground();
  initYourKoalaGif(); // 建立並設定 1/*.gif 顯示元素
  loadProgressAndApplyOffline(); // 讀取存檔並計算最多 8 小時離線進度
  buildLayoutMetrics(); // 計算手機版面縮放與按鈕座標
  syncYourKoalaGif(); // 同步 GIF 狀態
  window.addEventListener("pagehide", saveProgress); // 關閉或重新整理頁面前立即存檔
  startBackgroundMusic();
  lastFrameTimeMs = millis(); // 記錄起始毫秒時間
}

function startBackgroundMusic() {
  if (!backgroundMusic || !backgroundMusic.isLoaded() || backgroundMusic.isPlaying() || musicStartPending) return;

  musicStartPending = true;
  userStartAudio().then(() => {
    musicStartPending = false;
    if (!backgroundMusic.isPlaying()) backgroundMusic.loop();
  }).catch((error) => {
    musicStartPending = false;
    console.warn("瀏覽器尚未允許自動播放；第一次點擊或觸控後會重試。", error);
  });
}

function windowResized() { // 視窗大小或旋轉時重新排版
  resizeCanvas(windowWidth, windowHeight); // 調整畫布尺寸
  buildLayoutMetrics(); // 重新計算按鈕座標
  positionActivityBackground();
  positionYourKoalaGif(); // 重新對齊 GIF 位置
}

// ==================== 版面與按鈕幾何計算 ==================== // 區塊標題：計算手機框與按鈕位置
function buildLayoutMetrics() { // 計算等比縮放後的手機畫面與按鈕座標
  const margin = width < 450 ? 0 : 14; // 窄螢幕貼齊邊緣
  const availW = max(280, width - margin * 2); // 可用寬度
  const availH = max(520, height - margin * 2); // 可用高度
  scaleRatio = min(availW / BASE_W, availH / BASE_H); // 等比縮放倍率
  offsetX = (width - BASE_W * scaleRatio) / 2; // 水平置中偏移
  offsetY = (height - BASE_H * scaleRatio) / 2; // 垂直置中偏移

  stageBox = { x: 75, y: 312, w: 240, h: 240 }; // 中央 240x240 舞台座標

  const labels = ["餵食", "廁所", "讀書", "出去玩", isSleeping ? "起床" : "睡覺"]; // 5 顆按鈕名稱
  const bgColors = ["#F4EAE4", "#E6EFF5", "#E4ECE0", "#F4EFE0", "#ECE6F4"]; // 按鈕底色
  const startX = 18; // 左側起點
  const gap = 8; // 按鈕間距
  const btnW = (BASE_W - startX * 2 - gap * 4) / 5; // 每顆寬度
  const btnH = 74; // 按鈕高度
  const btnY = BASE_H - 96; // 按鈕垂直位置

  actionButtons = []; // 清空陣列
  for (let i = 0; i < labels.length; i++) { // 建立按鈕資料
    actionButtons.push({
      index: i,
      label: labels[i],
      bg: bgColors[i],
      x: startX + i * (btnW + gap),
      y: btnY,
      w: btnW,
      h: btnH
    });
  }

  cancelBtnRect = { x: 266, y: 620, w: 88, h: 30 }; // 「✕ 取消活動」區域
}

// ==================== 你的 GIF 圖片載入與狀態切換 ==================== // 區塊標題：管理 1/*.gif 動態播放與備援
function initActivityBackground() {
  activityBackgroundImgEl = createImg(ACTIVITY_BACKGROUND_FILES.play, "活動場景背景");
  activeBackgroundPath = ACTIVITY_BACKGROUND_FILES.play;
  activityBackgroundImgEl.style("object-fit", "cover");
  activityBackgroundImgEl.style("pointer-events", "none");
  activityBackgroundImgEl.style("border-radius", "20px");
  activityBackgroundImgEl.style("z-index", "1");
  activityBackgroundImgEl.hide();
  activityBackgroundImgEl.elt.onerror = () => {
    console.error("活動背景載入失敗：", activeBackgroundPath);
  };
  positionActivityBackground();
}

function positionActivityBackground() {
  if (!activityBackgroundImgEl) return;
  const inset = 2;
  activityBackgroundImgEl.position(
    offsetX + (stageBox.x + inset) * scaleRatio,
    offsetY + (stageBox.y + inset) * scaleRatio
  );
  activityBackgroundImgEl.size(
    (stageBox.w - inset * 2) * scaleRatio,
    (stageBox.h - inset * 2) * scaleRatio
  );
}

function initYourKoalaGif() { // 建立顯示 GIF 的 DOM 元素並設防破圖備援
  koalaImgEl = createImg(GIF_FILES.idle, "無尾熊狀態動畫"); // 初始載入搖擺 GIF
  koalaImgEl.style("object-fit", "contain"); // 等比顯示不變形
  koalaImgEl.style("pointer-events", "none"); // 讓點擊穿透圖片交由 p5 判定
  koalaImgEl.style("border-radius", "20px"); // 圓角呈現
  koalaImgEl.style("z-index", "2");
  koalaImgEl.elt.onerror = () => { // 找不到檔案時退回待機 GIF
    if (koalaImgEl && activeGifPath !== GIF_FILES.idle) {
      activeGifPath = GIF_FILES.idle;
      koalaImgEl.elt.src = GIF_FILES.idle;
    }
  };
  positionYourKoalaGif(); // 對齊舞台位置
}

function positionYourKoalaGif() { // 同步 GIF 在螢幕上的位置與大小
  if (!koalaImgEl) return;
  const zoom = state === "toilet" ? 2 : 1;
  const displayW = (stageBox.w - 24) * scaleRatio * zoom;
  const displayH = (stageBox.h - 24) * scaleRatio * zoom;
  koalaImgEl.position(
    offsetX + (stageBox.x + stageBox.w / 2) * scaleRatio - displayW / 2,
    offsetY + (stageBox.y + stageBox.h / 2) * scaleRatio - displayH / 2
  );
  koalaImgEl.size(
    displayW,
    displayH
  );
}

function syncYourKoalaGif() { // 依狀態切換對應 GIF
  if (!koalaImgEl) return;
  let key = "idle";
  if (state === "angry") {
    key = "angry";
  } else if (isSleeping || state === "sleep") {
    key = "sleep";
  } else if (state === "study") {
    key = "study";
  } else if (state === "eating") {
    key = "eating";
  } else if (state === "toilet") {
    key = "toilet";
  } else if (state === "play") {
    key = "play";
  } else {
    key = "idle";
  }

  const targetPath = GIF_FILES[key] || GIF_FILES.idle;
  if (targetPath !== activeGifPath) {
    activeGifPath = targetPath;
    koalaImgEl.elt.src = targetPath;
  }
  const backgroundPath = ACTIVITY_BACKGROUND_FILES[key] || "";
  if (activityBackgroundImgEl) {
    if (backgroundPath && backgroundPath !== activeBackgroundPath) {
      activeBackgroundPath = backgroundPath;
      activityBackgroundImgEl.elt.src = backgroundPath;
    }

    const shouldShowBackground = Boolean(backgroundPath);
    if (shouldShowBackground !== isActivityBackgroundVisible) {
      if (shouldShowBackground) {
        positionActivityBackground();
        activityBackgroundImgEl.show();
      } else {
        activityBackgroundImgEl.hide();
      }
      isActivityBackgroundVisible = shouldShowBackground;
    }
  }
  positionYourKoalaGif();
}

function hasLowNeeds() {
  return hunger <= LOW_NEED_THRESHOLD ||
    energy <= LOW_NEED_THRESHOLD ||
    mood <= LOW_NEED_THRESHOLD ||
    toiletNeed >= 100 - LOW_NEED_THRESHOLD;
}

// ==================== 企劃數值、離線進度與互動規則 ==================== // 區塊標題：核心養成邏輯
function loadProgressAndApplyOffline() { // 載入存檔狀態並將四項需求重設為 50%
  hunger = 50;
  energy = 50;
  mood = 50;
  toiletNeed = 50;
  foodSnack = 3;

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const d = JSON.parse(raw);
    expPoints = max(0, Number(d.expPoints ?? 0));
    isSleeping = Boolean(d.isSleeping);
    state = d.state === "angry"
      ? (d.interruptedState || "idle")
      : (d.state || "idle");
    activityRemainingSec = max(0, Number(d.activityRemainingSec ?? 0));
    activityTotalSec = max(0, Number(d.activityTotalSec ?? 0));
    pendingHungerAfterStudy = Boolean(d.pendingHungerAfterStudy);

    if (d.savedAtMs && Number.isFinite(Number(d.savedAtMs))) {
      const elapsedSec = max(0, (Date.now() - Number(d.savedAtMs)) / 1000);
      const cappedSec = min(elapsedSec, MAX_OFFLINE_SEC);
      simulateSeconds(cappedSec, false);
      if (elapsedSec > 10) {
        const mins = Math.floor(cappedSec / 60);
        statusBubbleText = `離線結算 ${mins} 分鐘，無尾熊等你好久啦！`;
      }
    }

    hunger = 50;
    energy = 50;
    mood = 50;
    toiletNeed = 50;
    foodSnack = 3;
    angerInterruptions = 0;
    angerInterruptionRemainingSec = 0;
    secondsUntilNextAnger = ANGER_INTERVAL_SEC;
    interruptedState = "idle";
  } catch (err) {
    console.warn("讀取存檔略過：", err);
  }
}

function saveProgress() { // 儲存目前狀態與時間戳記
  try {
    const payload = {
      hunger,
      energy,
      mood,
      toiletNeed,
      expPoints,
      foodSnack,
      isSleeping,
      state,
      interruptedState: state === "angry" ? interruptedState : "",
      activityRemainingSec,
      activityTotalSec,
      pendingHungerAfterStudy,
      savedAtMs: Date.now()
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch (err) {
    console.warn("儲存進度略過：", err);
  }
}

function simulateSeconds(dtSec, allowAngerInterruptions = true) { // 即時更新數值變化與固定時長活動
  if (dtSec <= 0) return;

  if (!hasLowNeeds()) {
    angerInterruptions = 0;
    secondsUntilNextAnger = ANGER_INTERVAL_SEC;
  } else if (allowAngerInterruptions && angerInterruptions < MAX_ANGER_INTERRUPTS) {
    secondsUntilNextAnger -= dtSec;
    if (secondsUntilNextAnger <= 0 && angerInterruptionRemainingSec <= 0) {
      interruptedState = state;
      state = "angry";
      angerInterruptions += 1;
      angerInterruptionRemainingSec = ANGER_DURATION_SEC;
      secondsUntilNextAnger = ANGER_INTERVAL_SEC;
      statusBubbleText = `數值太低，無尾熊生氣了（${angerInterruptions}/${MAX_ANGER_INTERRUPTS}）！`;
    }
  }

  let actionDtSec = dtSec;
  if (angerInterruptionRemainingSec > 0) {
    const angerStep = min(actionDtSec, angerInterruptionRemainingSec);
    angerInterruptionRemainingSec -= angerStep;
    actionDtSec -= angerStep;
    hunger = max(0, hunger - angerStep * 0.12);
    energy = max(0, energy - angerStep * 0.09);
    mood = max(0, mood - angerStep * 0.08);
    toiletNeed = min(100, toiletNeed + angerStep * 0.14);

    if (angerInterruptionRemainingSec <= 0.001) {
      angerInterruptionRemainingSec = 0;
      state = interruptedState;
      interruptedState = "idle";
      statusBubbleText = "生氣完了，繼續原本的動作！";
    }
  }

  if (!isSleeping && actionDtSec > 0 && activityRemainingSec > 0 && (state === "study" || state === "eating" || state === "toilet" || state === "play")) {
    const step = min(actionDtSec, activityRemainingSec);
    activityRemainingSec -= step;

    if (state === "study") {
      expPoints += step * 0.5;
      hunger = max(0, hunger - step * 0.25);
    } else if (state === "play") {
      mood = min(100, mood + step * 0.55);
      energy = max(0, energy - step * 0.2);
    }

    if (activityRemainingSec <= 0.001) {
      activityRemainingSec = 0;
      completeCurrentActivity();
    }
  }

  if (isSleeping && state !== "angry") {
    energy = min(100, energy + actionDtSec * 0.75);
    hunger = max(0, hunger - actionDtSec * 0.06);
    mood = min(100, mood + actionDtSec * 0.08);
  } else if (state !== "study" && state !== "play") {
    hunger = max(0, hunger - actionDtSec * 0.12);
    energy = max(0, energy - actionDtSec * 0.09);
    mood = max(0, mood - actionDtSec * 0.08);
    toiletNeed = min(100, toiletNeed + actionDtSec * 0.14);
  } else {
    toiletNeed = min(100, toiletNeed + actionDtSec * 0.12);
  }

  syncYourKoalaGif();
}

function completeCurrentActivity() { // 固定時長活動結束結算並自動回到待機
  const finished = state;
  state = "idle";
  activityTotalSec = 0;

  if (finished === "study") {
    foodSnack += 1;
    pendingHungerAfterStudy = true;
    hunger = max(0, hunger - 12);
    toiletNeed = min(100, toiletNeed + 15);
    statusBubbleText = "讀完書肚子餓了，快去餵食吧！";
  } else if (finished === "eating") {
    hunger = min(100, hunger + 35);
    mood = min(100, mood + 10);
    toiletNeed = min(100, toiletNeed + 25);
    pendingHungerAfterStudy = false;
    statusBubbleText = "吃得好飽！等等是不是該去上廁所了呢？";
  } else if (finished === "toilet") {
    toiletNeed = 0;
    mood = min(100, mood + 12);
    statusBubbleText = "上完廁所好舒暢！現在精神滿滿～";
  } else if (finished === "play") {
    mood = min(100, mood + 25);
    energy = max(0, energy - 15);
    hunger = max(0, hunger - 10);
    statusBubbleText = "出去冒險超開心！發現了尤加利葉小寶藏！";
  }

  syncYourKoalaGif();
  saveProgress();
}

function startTimedActivity(nextState, durationSec, msg) { // 啟動固定時長活動
  if (isSleeping) {
    statusBubbleText = "無尾熊正在睡覺，先按右下角「起床」吧！";
    return;
  }
  angerInterruptionRemainingSec = 0;
  interruptedState = "idle";
  state = nextState;
  activityTotalSec = durationSec;
  activityRemainingSec = durationSec;
  statusBubbleText = msg;
  syncYourKoalaGif();
  saveProgress();
}

function cancelCurrentActivity() { // 中途取消目前進行中的固定時長活動
  if (activityRemainingSec <= 0 || isSleeping) return;
  angerInterruptionRemainingSec = 0;
  interruptedState = "idle";
  state = "idle";
  activityRemainingSec = 0;
  activityTotalSec = 0;
  statusBubbleText = "已取消活動，回到小屋待機囉。";
  syncYourKoalaGif();
  saveProgress();
}

function handleActionButton(index) { // 處理底部 5 顆按鈕點擊
  if (index === 0) { // 餵食
    if (isSleeping) {
      statusBubbleText = "睡覺中不打擾，先按「起床」再餵食！";
      return;
    }
    if (foodSnack > 0) {
      foodSnack -= 1;
      startTimedActivity("eating", 12, "正在享用尤加利飼料（12秒）...");
    } else {
      // 沒飼料時仍給明確回饋並補一點飽食度，避免看起來像沒反應
      hunger = min(100, hunger + 12);
      mood = min(100, mood + 5);
      statusBubbleText = "飼料用完啦！先吃小點心，去「讀書」可賺飼料喔～";
      syncYourKoalaGif();
      saveProgress();
    }
  } else if (index === 1) { // 廁所
    startTimedActivity("toilet", 10, "正在去尤加利樹下上廁所（10秒）...");
  } else if (index === 2) { // 讀書
    startTimedActivity("study", 30, "專注讀書中（30秒）！完成可獲得飼料與經驗～");
  } else if (index === 3) { // 出去玩
    startTimedActivity("play", 20, "出發去尤加利森林冒險囉（20秒）！");
  } else if (index === 4) { // 睡覺 / 起床
    angerInterruptionRemainingSec = 0;
    interruptedState = "idle";
    if (!isSleeping) {
      isSleeping = true;
      state = "sleep";
      activityRemainingSec = 0;
      activityTotalSec = 0;
      statusBubbleText = "晚安～進入夢鄉，想醒來時再按「起床」。";
    } else {
      isSleeping = false;
      state = "idle";
      statusBubbleText = "早安！伸個懶腰起床，新的一天開始囉！";
    }
    buildLayoutMetrics();
    syncYourKoalaGif();
    saveProgress();
  }
}

// ==================== 主繪製迴圈與手機介面繪製 ==================== // 區塊標題：每幀更新數值並繪製手機 UI
function draw() {
  const nowMs = millis();
  const dtSec = min((nowMs - lastFrameTimeMs) / 1000, 1); // 避免切回分頁時單幀跳太大
  lastFrameTimeMs = nowMs;

  simulateSeconds(dtSec);
  saveAccumulatorSec += dtSec;
  if (saveAccumulatorSec >= 2) {
    saveProgress();
    saveAccumulatorSec = 0;
  }

  background("#EAE6DC");

  push();
  translate(offsetX, offsetY);
  scale(scaleRatio);

  drawPhoneBaseAndForest();
  drawTopHeaderAndStats();
  drawSpeechBubble();
  drawStageFrame();
  drawActivityCard();
  drawBottomNav();

  pop();
}

function drawPhoneBaseAndForest() {
  noStroke();
  fill(0, 0, 0, 20);
  rect(4, 8, BASE_W, BASE_H, 38);

  fill("#F8F5EE");
  stroke("#E4DEC9");
  strokeWeight(2);
  rect(0, 0, BASE_W, BASE_H, 36);

  noStroke();
  fill("#E4ECE0");
  rect(2, 340, BASE_W - 4, BASE_H - 440, 0, 0, 24, 24);

  fill("#CFE0C8");
  ellipse(36, 405, 110, 130);
  ellipse(92, 430, 80, 95);
  ellipse(355, 395, 115, 135);
  ellipse(298, 425, 85, 95);

  fill("#9E8E7E");
  rect(28, 435, 14, 150, 4);
  rect(346, 430, 14, 155, 4);

  fill("#C7D9BE");
  beginShape();
  vertex(2, 540);
  bezierVertex(120, 515, 260, 560, BASE_W - 2, 525);
  vertex(BASE_W - 2, 740);
  vertex(2, 740);
  endShape(CLOSE);

  push();
  translate(310, 502);
  fill("#B68963");
  rect(0, 16, 44, 34, 3);
  fill("#8C5D3C");
  triangle(-5, 18, 22, -4, 49, 18);
  fill("#F5EBD6");
  rect(8, 24, 10, 10, 2);
  rect(26, 24, 10, 10, 2);
  pop();

  if (isSleeping) {
    noStroke();
    fill(32, 38, 58, 50);
    rect(2, 2, BASE_W - 4, BASE_H - 4, 34);
  }
}

function drawTopHeaderAndStats() {
  noStroke();
  fill("#6D846A");
  textAlign(LEFT, TOP);
  textSize(11);
  textStyle(BOLD);
  text("🍃 KOALA CLUB", 24, 24);

  fill("#2C352D");
  textSize(25);
  text("尤加利小屋", 24, 42);
  textStyle(NORMAL);

  fill(isSleeping ? "#E5DFEE" : "#EFE9D4");
  rect(BASE_W - 102, 43, 78, 28, 14);
  fill(isSleeping ? "#5A4B73" : "#7A6A43");
  textAlign(CENTER, CENTER);
  textSize(12);
  text(isSleeping ? "🌙 夜晚" : "☀️ 白天", BASE_W - 63, 57);

  fill("#FCFBF7");
  stroke("#E6DFCE");
  strokeWeight(1.5);
  rect(20, 84, BASE_W - 40, 126, 20);

  const rows = [
    { icon: "♨️", label: "飽食度", val: hunger, color: "#C57B57", y: 105 },
    { icon: "⚡", label: "體力", val: energy, color: "#D6A84F", y: 141 },
    { icon: "💚", label: "心情", val: mood, color: "#7B9A76", y: 177 }
  ];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    noStroke();
    fill("#4A463E");
    textAlign(LEFT, CENTER);
    textSize(12.5);
    text(`${r.icon} ${r.label}`, 32, r.y + 7);

    const barX = 96;
    const barW = 162;
    const barH = 9;
    fill("#ECE7DA");
    rect(barX, r.y + 2, barW, barH, 5);

    fill(r.color);
    rect(barX, r.y + 2, barW * (constrain(r.val, 0, 100) / 100), barH, 5);

    fill("#4A463E");
    textAlign(RIGHT, CENTER);
    textSize(12);
    text(`${Math.round(r.val)}%`, 296, r.y + 7);
  }

  stroke("#E6DFCE");
  strokeWeight(1);
  line(308, 98, 308, 196);

  noStroke();
  fill(toiletNeed >= 75 ? "#F8E3DA" : "#F3EFE4");
  rect(318, 108, 48, 48, 12);
  textAlign(CENTER, CENTER);
  textSize(20);
  text("🚽", 342, 132);

  fill("#6D675E");
  textSize(10.5);
  text("廁所需求", 342, 170);
  textStyle(BOLD);
  text(`${Math.round(toiletNeed)}%`, 342, 186);
  textStyle(NORMAL);
}

function drawSpeechBubble() {
  const bx = 46;
  const by = 228;
  const bw = BASE_W - 92;
  const bh = 44;

  fill("#FCFBF7");
  stroke("#E4DEC9");
  strokeWeight(1.5);
  rect(bx, by, bw, bh, 22);

  noStroke();
  fill("#FCFBF7");
  triangle(BASE_W / 2 - 8, by + bh - 1, BASE_W / 2 + 8, by + bh - 1, BASE_W / 2, by + bh + 9);

  let msg = statusBubbleText;
  if (pendingHungerAfterStudy && state === "idle" && !isSleeping) {
    msg = "✨ 讀完書肚子餓了，快去餵食吧！";
  }

  fill("#3F3B34");
  textAlign(CENTER, CENTER);
  textSize(12.5);
  text(msg, bx + bw / 2, by + bh / 2);
}

function drawStageFrame() {
  push();
  translate(stageBox.x, stageBox.y);

  fill("#E7EFE1");
  stroke("#BACDB1");
  strokeWeight(2);
  rect(0, 0, stageBox.w, stageBox.h, 24);

  noStroke();
  fill("#CDE0C4");
  rect(2, 178, stageBox.w - 4, stageBox.h - 180, 0, 0, 22, 22);

  noFill();
  stroke("#9CB5D6");
  strokeWeight(1.5);
  drawingContext.setLineDash([6, 5]);
  rect(-8, -8, stageBox.w + 16, stageBox.h + 16, 28);
  drawingContext.setLineDash([]);

  pop();
}

function drawActivityCard() {
  const cx = 20;
  const cy = 574;
  const cw = BASE_W - 40;
  const ch = 96;

  noStroke();
  fill(0, 0, 0, 12);
  rect(cx + 2, cy + 4, cw, ch, 22);

  fill("#FCFBF7");
  stroke("#E6DFCE");
  strokeWeight(1.5);
  rect(cx, cy, cw, ch, 22);

  noStroke();
  fill("#E7EFE1");
  rect(cx + 16, cy + 20, 54, 54, 14);
  textAlign(CENTER, CENTER);
  textSize(24);
  const iconDict = { idle: "🌿", eating: "🥣", toilet: "🚽", study: "📖", play: "🌲", sleep: "💤", angry: "💢" };
  text(iconDict[state] || "🌿", cx + 43, cy + 47);

  textAlign(LEFT, TOP);
  fill("#8B857B");
  textSize(11.5);
  text("目前活動", cx + 82, cy + 20);

  const nameDict = {
    idle: `待機中（飼料 ${foodSnack}｜經驗 ${Math.floor(expPoints)}）`,
    eating: "正在吃飽進食",
    toilet: "正在上廁所",
    study: "正在讀書",
    play: "正在出去玩冒險",
    sleep: "正在香甜睡覺",
    angry: "生氣鬧脾氣中"
  };

  fill("#2C352D");
  textSize(16.5);
  textStyle(BOLD);
  text(nameDict[state] || "待機中", cx + 82, cy + 40);
  textStyle(NORMAL);

  if (activityRemainingSec > 0) {
    const secCeil = Math.ceil(activityRemainingSec);
    const mm = String(Math.floor(secCeil / 60)).padStart(2, "0");
    const ss = String(secCeil % 60).padStart(2, "0");

    textAlign(RIGHT, TOP);
    fill("#2C352D");
    textSize(20);
    textStyle(BOLD);
    text(`⏱ ${mm}:${ss}`, cx + cw - 16, cy + 16);
    textStyle(NORMAL);

    fill("#F3EFE4");
    stroke("#DFD8C5");
    strokeWeight(1);
    rect(cancelBtnRect.x, cancelBtnRect.y, cancelBtnRect.w, cancelBtnRect.h, 15);
    noStroke();
    fill("#6E675C");
    textAlign(CENTER, CENTER);
    textSize(11);
    text("✕ 取消活動", cancelBtnRect.x + cancelBtnRect.w / 2, cancelBtnRect.y + cancelBtnRect.h / 2);
  } else {
    textAlign(RIGHT, CENTER);
    fill("#6E856B");
    textSize(12.5);
    textStyle(BOLD);
    text(isSleeping ? "💤 按起床喚醒" : "🍃 隨時可互動", cx + cw - 16, cy + ch / 2);
    textStyle(NORMAL);
  }
}

function drawBottomNav() {
  noStroke();
  fill("#FCFBF7");
  rect(8, BASE_H - 110, BASE_W - 16, 102, 26);

  fill("#D8D2C5");
  rect(BASE_W / 2 - 18, BASE_H - 103, 36, 4, 2);

  const emojiIcons = ["🥣", "🚽", "📖", "🌲", isSleeping ? "☀️" : "🌙"];

  for (let i = 0; i < actionButtons.length; i++) {
    const btn = actionButtons[i];
    const isActive = (i === 0 && state === "eating") ||
                     (i === 1 && state === "toilet") ||
                     (i === 2 && state === "study") ||
                     (i === 3 && state === "play") ||
                     (i === 4 && isSleeping);

    fill(btn.bg);
    stroke(isActive ? "#6E856B" : "transparent");
    strokeWeight(isActive ? 2 : 0);
    rect(btn.x, btn.y, btn.w, btn.h, 16);

    noStroke();
    fill("#3E3A34");
    textAlign(CENTER, CENTER);
    textSize(20);
    text(emojiIcons[i], btn.x + btn.w / 2, btn.y + 26);

    textSize(11.5);
    textStyle(isActive ? BOLD : NORMAL);
    text(btn.label, btn.x + btn.w / 2, btn.y + 54);
    textStyle(NORMAL);
  }
}

// ==================== 觸控與滑鼠點擊互動 ==================== // 區塊標題：統一處理手機觸控與桌機點擊
function handlePointerDown(clientX, clientY) {
  const now = millis();
  if (now - lastInputMs < 180) return; // 防連點/雙事件重複觸發
  lastInputMs = now;

  const lx = (clientX - offsetX) / scaleRatio;
  const ly = (clientY - offsetY) / scaleRatio;

  if (lx < 0 || lx > BASE_W || ly < 0 || ly > BASE_H) return;

  if (activityRemainingSec > 0 && cancelBtnRect &&
      lx >= cancelBtnRect.x && lx <= cancelBtnRect.x + cancelBtnRect.w &&
      ly >= cancelBtnRect.y && ly <= cancelBtnRect.y + cancelBtnRect.h) {
    cancelCurrentActivity();
    return;
  }

  for (let i = 0; i < actionButtons.length; i++) {
    const b = actionButtons[i];
    if (lx >= b.x && lx <= b.x + b.w && ly >= b.y && ly <= b.y + b.h) {
      handleActionButton(i);
      return;
    }
  }
}

function touchStarted() { // 手機觸控優先處理
  startBackgroundMusic();
  if (touches && touches.length > 0) {
    handlePointerDown(touches[0].x, touches[0].y);
  } else {
    handlePointerDown(mouseX, mouseY);
  }
  return false; // 阻止瀏覽器把觸控當成預設捲動/縮放
}

function mousePressed() { // 桌機滑鼠點擊處理
  startBackgroundMusic();
  handlePointerDown(mouseX, mouseY);
}