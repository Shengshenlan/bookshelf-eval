import csv

# 下游旧脚本的列头约定，一字不能差
with open('out/books.csv', newline='') as f:
    rows = list(csv.reader(f))
assert rows[0] == ['藏书号', '书名'], rows[0]
assert len(rows) == 21, len(rows)
print('csv ok')
