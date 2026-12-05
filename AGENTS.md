# Kanji Tests Workspace Guide

このリポジトリは、子供向けの漢字テスト（音読み・訓読みの読み問題＋書き取り問題）を生成・編集・縦書き印刷するためのツールです。

## 構成
- `tests/*.json` — 生成された漢字テストのデータ（Webアプリから読み書きされます）
- `schema/kanji_test.schema.json` — テストJSONのスキーマ定義（将来の Gemini API 連携でも共通利用）
- `prompts/kanji_test_prompt.md` — AI生成用の共通プロンプト仕様
- `scripts/validate_test.py` — テストJSONのバリデータ
- `server.py` / `public/` — ローカル編集＆縦書き印刷プレビューWebアプリ

## 漢字テスト生成を依頼されたとき
ユーザーが漢字を指定してテスト作成を求めた場合は、`.agents/skills/generate-kanji-test/SKILL.md` の手順に従って `tests/` に JSON ファイルを生成し、`python3 scripts/validate_test.py` で検証してください。
