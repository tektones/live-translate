[English](README.md) · [한국어](README.ko.md) · **中文**

# 实时翻译（Live Translate）

把讲课、演讲或对话实时翻译成你的母语字幕。可在 Mac、Windows、Android 和 iPhone 的浏览器中运行，无需安装，无需注册。

**立即打开：https://tektones.github.io/live-translate/**

## 工作原理

浏览器录下麦克风声音，用**你自己的 Gemini API 密钥**直接发送到 Google 的 Gemini Live Translate 模型。说话的同时，译文就会显示在屏幕上。本应用没有服务器：页面只是一个静态文件，你的音频和密钥不会经过我们。

## 开始使用

1. 在 [Google AI Studio](https://aistudio.google.com/apikey) 免费获取 API 密钥（有 Google 账号即可）。
2. 打开应用，粘贴密钥，点击**测试密钥**，再点**保存并开始**。
3. 选择要翻译成的语言，点击**开始**。请把设备放在说话人附近。
4. 停止后，可将记录保存为纯文本（txt）、含原文和时间的 Markdown（md）或字幕文件（srt）。

### 像应用一样安装

- **iPhone / iPad（Safari）：** 分享 → 添加到主屏幕
- **Android（Chrome）：** 菜单 → 安装应用 / 添加到主屏幕
- **Mac：** Safari → 文件 → 添加到程序坞，或 Chrome / Edge → 安装
- **Windows：** Edge 或 Chrome → 将此站点作为应用安装

## 须知

- **请保持屏幕常亮。** 页面切到后台时，浏览器会停止麦克风。应用运行时会阻止屏幕熄灭。
- **流量：** 每小时约 350–400 MB（上传音频、下载翻译语音，下载的语音会被丢弃）。尽量使用 Wi-Fi。
- **免费层级：** 我们测试时，一个免费密钥完整翻译了一节 87 分钟的课。限额由 Google 决定，可能会变。达到限额时，应用会显示 Google 的提示。
- **隐私：** 在 Gemini 免费层级下，Google 可能使用提交的内容改进其产品。请勿在免费层级处理保密音频。密钥只保存在此浏览器的本地存储中，可在设置中删除。
- **准确性：** 人名和术语可能有误。需要可靠笔记时，请另外录音。

## 开发

纯 HTML、CSS、JavaScript，无需构建。浏览器只在 `https` 或 `http://localhost` 下允许使用麦克风：

```bash
python3 -m http.server 8000
```

## 许可

MIT。由 [tektones](https://tektones.github.io) 制作。
