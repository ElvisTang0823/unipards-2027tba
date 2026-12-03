# 6998 團隊介紹

> 這份內容用來確認 `/team/6998/intro` 能正確呈現 Markdown 與 GFM 語法。\
> 團隊介紹可以使用多段文字、清單、圖片與連結。

## 標題與文字樣式

這是一般段落。可以用 **粗體**、*斜體*、***粗斜體***、~~刪除線~~，也可以在句子中放 `inline code`。

文字可以在同一段落換行，\
行尾加兩個空格會產生換行。

### 標題層級三

#### 標題層級四

##### 標題層級五

###### 標題層級六

## 清單

### 無序與巢狀清單

- 設計機構
- 製作機器人
  - CAD 設計
  - 零件加工
- 撰寫程式

### 有序清單

1. 發想與設計
2. 組裝與測試
3. 參加比賽

### 任務清單（GFM）

- [x] 完成機器人設計
- [x] 測試程式功能
- [ ] 準備下一場比賽

## 引言

> FIRST Robotics Competition 結合科學、科技、工程與數學。
>
> > 團隊合作與持續改進，也是比賽的重要精神。

## 程式碼

行內程式碼：`const teamNumber = 6998`

```ts
type Team = {
  number: number;
  name: string;
};

const team: Team = {
  number: 6998,
  name: "Unipards",
};
```

## 連結與圖片

[FIRST 官方網站](https://www.firstinspires.org/)

自動連結：<https://www.firstinspires.org/>、<mailto:team@example.com>

GFM 裸網址自動連結：
www.example.com

下面的圖片使用相對於隊伍資料夾的路徑：

![6998 隊伍照片（Markdown 圖片語法測試）](img/1.jpg)

## 表格（GFM）

| 項目 | 說明 | 狀態 |
| :--- | :---: | ---: |
| 設計 | 機構與 CAD | 完成 |
| 程式 | 機器人控制 | 測試中 |
| 團隊 | 合作與溝通 | 持續進行 |

## 分隔線與註腳

上方是分隔線：

---

FRC 是一段持續學習的旅程。[^frc]

[^frc]: FIRST Robotics Competition 的縮寫。

## HTML 安全處理

一般 Markdown 與 GFM 語法會轉成語意化 HTML。原始 HTML 不會直接執行，以避免不安全內容。