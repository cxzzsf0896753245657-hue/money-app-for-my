# 記帳本（打包成 Android APK）

這個專案把「記帳本」網頁 App 用 Capacitor 包成 Android APK，並由 GitHub Actions 自動打包，你不需要在電腦上安裝 Android Studio。

## 檔案說明

| 路徑 | 用途 |
|---|---|
| `www/index.html` | App 本體（單一檔案，所有功能都在裡面） |
| `www/manifest.webmanifest`、`www/sw.js`、`www/icon-*.png` | 網頁版「加到主畫面」與離線快取用 |
| `assets/` | APK 的 App 圖示來源（1024 像素） |
| `capacitor.config.json`、`package.json`、`package-lock.json` | 打包設定（App 名稱、套件版本；lock 檔固定實際版本，打包更穩定） |
| `.github/workflows/build-apk.yml` | 打包 APK 的自動流程 |
| `.github/workflows/update-prices.yml`、`scripts/update_prices.py`、`symbols.txt` | 每天自動抓股價（可選） |

## 一、打包 APK（全自動）

- `www/`、`assets/`、`package.json`、`capacitor.config.json` 有更新並推送到 `main`，GitHub Actions 就會自動打包（約 5～10 分鐘）。
- 打包完成會自動發布到 **Releases**，版本號是 `v1.0.執行次數`。
- **最新版固定下載連結**（存成手機書籤，點了就下載最新 APK）：
  `https://github.com/cxzzsf0896753245657-hue/money-app-for-my/releases/latest/download/money-app.apk`
- **線上更新（v1.0.24 起）**：App 開啟時會自動檢查 `www/index.html` 有沒有新版，有的話在背景下載，畫面下方出現「新版已下載完成 → 立即套用」。不用再下載 APK。
  - 只有加了新的手機功能（新套件、圖示、權限）時才需要重新安裝 APK。
  - 套用後若 App 打不開，下次開啟會自動退回安裝包內建的版本；改裝新的 APK 後也會自動丟掉舊的線上版本。
  - 這個功能讀的是公開的 raw.githubusercontent.com，repo 改成 Private 就會失效。
  - 修改 `www/index.html` 時請一併更新裡面的 `APP_VER`（日期即可）。打包 APK 時會自動改寫成 `1.0.執行次數`；線上更新的版本則顯示檔案裡的日期，日期有變才會觸發「更新前自動備份」。
  - 開啟時會先顯示上次的首頁畫面（存在手機裡），程式載入完再換成最新資料，看起來比較快。
- 想手動重打包：到 **Actions** → **build-apk** → **Run workflow**。
- 只有 `prices.json` 變動（每天抓股價）不會觸發打包。
- 手機 App 全新安裝時是空白的（只有一個「現金」帳戶），請到「更多 → 備份與還原」還原備份；網頁版第一次開啟則會載入範例資料。
- 手機要允許「安裝未知來源的應用程式」。新版直接安裝即可覆蓋，資料會保留。

## 二、每日更新股價（可選）

1. 編輯 `symbols.txt`，換成你的持股代號（刪掉的代號，下次更新時也會從 `prices.json` 移除），格式 `tw:2330`、`us:AAPL`、`sg:D05`（新加坡股，不用加 .SI）、`fund:A36004`（基金，填鉅亨網代碼：在鉅亨網打開該基金頁面，網址裡 A 開頭的那段就是）（App 裡「帳戶詳情 → 持股 → 代號清單」可以複製；或在那裡貼上 GitHub fine-grained token（只選這個 repo，Contents 與 Actions 開 Read and write），App 會自動把新持股加進 `symbols.txt` 並觸發更新，token 只存在手機）。
2. （自動）股票另外會抓近 1／3／5 年年化報酬、近 12 個月配息、殖利率與除息日，顯示在持股明細；台股下次除息日取自證交所預告表，其他市場為依去年同期推算的預估。基金只有每日淨值（鉅亨網非官方介面，改版可能失效）。
3. 到 Actions → **update-prices** → Run workflow 手動跑一次，之後平日台灣時間 16:30 會自動更新，結果存在 repo 根目錄的 `prices.json`。
4. 在 App 的「帳戶詳情 → 持股 → 代號清單」最下面，貼上股價檔網址：
   `https://raw.githubusercontent.com/你的帳號/你的倉庫/main/prices.json`
   （Private repo 讀不到，需要改成 Public）。
5. 債券等沒有公開報價的商品，請在 App 裡選「手動報價」自行輸入。

APK 版沒填網址時，預設讀本專案的 `prices.json`（raw.githubusercontent.com）；另外也會直接連證交所、Yahoo、鉅亨網抓價。不在 `symbols.txt` 裡的股票，APK 版也會自己向 Yahoo 抓近 1／3／5 年報酬、配息與近半年收盤價（每檔每天一次），台股再加上證交所的除息預告；所以 `symbols.txt` 只需要放想讓網頁版也看得到的代號。

通膨率：先試 IMF 公開資料（目前會擋 GitHub 的自動抓取），抓不到就用 `scripts/update_prices.py` 裡 `MANUAL_CPI` 的主計總處全年數字，每年 1 月公布後加一行即可。

## 三、App 識別碼與更新

Android 用三樣東西判斷「這是不是同一個 App、能不能直接更新」：

| 項目 | 設定位置 | 目前值 |
|---|---|---|
| App 識別碼（appId） | `capacitor.config.json` | `com.example.moneyapp` |
| 簽章金鑰 | `signing/money-app.keystore` | 已建立，打包時固定使用 |
| 版本號（versionCode） | 打包時自動設為第幾次執行 | 每次打包自動加一 |

- **appId 不要再改**。改了就會被當成另一個 App，無法覆蓋舊的、資料也不會帶過去。
- **簽章金鑰請保留好**。換了金鑰，手機會拒絕覆蓋安裝，只能先解除安裝（資料會消失）。這個金鑰和密碼都放在專案裡，方便你不用另外設定；repo 是公開的話，任何人都能用它簽出同名 App，所以**只從自己的 Releases 下載安裝**，也不要把它拿去上架。
- 更新時直接安裝新的 APK 即可覆蓋，資料會保留。
- 如果你安裝過更早之前、還沒有固定簽章的 APK，第一次換成這一版需要先解除安裝（先備份）。

## 四、更新時資料會不會被蓋掉？

不會，前提是 appId 和簽章金鑰沒有換（本專案已固定）。資料與設定（帳戶、記錄、類別、預算、持股、定期定額、資產預測的輸入等）都存在手機上，更新 APK 只會換掉程式，不會動這些資料。App 內另外有三層保護：

1. **更新前自動留一份**：開啟新版時，會先把舊版資料複製一份。在「更多 → 備份與還原」可以按「還原」回到更新前的狀態。
2. **原生儲存雙重保存**：資料同時寫到 Android 原生儲存。萬一網頁儲存區被系統清掉，下次開啟會自動從原生儲存救回來。
3. **自動修復**：載入時會檢查資料格式，壞掉的項目會自動移除，不會整個 App 打不開。

「資產趨勢」的未實現損益每日記錄存在手機的另一個資料庫（IndexedDB），不在原生儲存的雙重保存範圍內，但「下載完整備份 JSON」與「複製備份文字」都會一併包含。

仍然會讓資料消失的情況：解除安裝、在系統設定按「清除資料」、換了 appId 或簽章金鑰。重要資料請定期用「備份與還原」另外存一份。

**發新版時**：把新的 `index.html` 放進 `www/`，並把檔案裡的 `APP_VER`（搜尋 `const APP_VER`）改成新的日期；推送後會自動打包，已安裝的 App 也會透過線上更新拿到新版。

## 五、手機返回鍵

APK 版的返回鍵會一層一層退回：關閉選單、關閉編輯畫面、回到上一頁、回到記帳本，最後在記帳本再按兩次才會離開 App。網頁版（瀏覽器、加到主畫面）也支援瀏覽器的返回鍵。

## 六、注意事項

- **資料只存在手機裡**。APK 版和瀏覽器版的資料是分開的：從網頁版搬過去，請先在網頁版「更多 → 備份與還原」複製備份，再到 APK 裡貼上還原。換手機、解除安裝前也請先備份。
- 這個 APK 可以自己安裝使用，但不能上架 Google Play。要上架需要另外建立私有的簽章金鑰（不要放進 repo）並改用 release 打包。
- 更新 App 內容：把新的 `index.html` 覆蓋到 `www/index.html` 並推送到 `main`，會自動打包。
- 如果 build-apk 失敗，點進失敗的步驟看紅字訊息，把訊息貼給我即可。
