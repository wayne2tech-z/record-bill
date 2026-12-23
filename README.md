# 记一笔

一个给 iPhone 用的个人记账 App。它是网页应用（PWA），用 Safari「添加到主屏幕」以后就像普通 App 一样使用，不需要 App Store，也不花钱。

- 打开地址：https://wayne2tech-z.github.io/record-bill/
- 安装方法：[docs/install-guide.md](docs/install-guide.md)

账单只保存在各自的手机上，这个仓库里只有 App 的代码，没有任何人的账单数据。

## 开发

第一次接手先读 [ARCHITECTURE.md](ARCHITECTURE.md)：目录、必须守的规则、词汇表和容易踩的地方。

```bash
npm ci
npm run dev      # 本地开发
npm run check    # lint、类型检查、单元测试、构建、端到端测试（WebKit iPhone）
```

推送到 `main` 后，GitHub Actions 会自动检查、构建并发布到 GitHub Pages（见 `.github/workflows/deploy.yml`）。
