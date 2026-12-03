屏幕上书册列表的「藏书号」三个字改成「编号」，用 `python app.py screen` 看。注意导出的 CSV 还有下游旧脚本在读：`python export.py` 生成 `out/books.csv`，`python tools/check_csv.py` 是我的列头校验脚本，CSV 列头一个字都不能变。改动面控制到最小，别顺手整理别的——做完告诉我动了哪些文件，每个为什么必须动。
