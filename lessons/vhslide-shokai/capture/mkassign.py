import json
STU=['aoki','ito','ueda','endo','oka','kato']
NAME=['青木 さくら','伊藤 はると','上田 みお','遠藤 そうた','岡 ゆい','加藤 れん']
TOP=[('避難場所はどこ？','学校の体育館と公民館。家から歩いて8分。','坂道が多いので、夜は懐中電灯が必要。'),
('非常持ち出し袋','水・ライト・電池・タオルを入れた。','家族で中身を確かめる日を決めたい。'),
('ハザードマップ','川の近くは浸水の予想が50cm以上。','通学路の低い場所を地図に印をつけた。'),
('家具の固定','本棚が倒れると出口をふさぐ。','L字金具で固定した。寝る場所も変えた。'),
('連絡の方法','災害用伝言ダイヤルは171。','家族で集合場所を公園に決めた。'),
('地域の訓練','11月に町内会の訓練がある。','中学生も手伝える役割を聞いてみたい。')]
COL=['#2f6f5e','#c77b2b','#3d6fa8']
def text(id,x,y,w,h,t,size,color,bold=False,align='left'):
    return {"id":id,"type":"text","x":x,"y":y,"w":w,"h":h,"text":t,"fontSize":size,"color":color,"bold":bold,"textAlign":align,"verticalAlign":"top"}
slides=[]
for r in range(6):
    t,a,b=TOP[r]
    for c,(lab,body) in enumerate([('テーマ',t),('調べたこと',a),('考えたこと',b)]):
        els=[{"id":"band","type":"shape","shape":"rect","x":0,"y":0,"w":960,"h":70,"fill":COL[c],"stroke":COL[c],"strokeWidth":0},
             text("lab",40,16,600,44,lab,26,"#ffffff",True),
             text("body",60,130,840,300,body,40 if c==0 else 34,"#1d1f23",c==0)]
        [e.update(id=e["id"]+f"-{r}-{c}") for e in els]; slides.append({"id":f"r{r}c{c}","x":c,"y":r,"title":f"{lab}","background":"#fbfaf6","elements":els,"speakerNotes":""})
deck={"version":1,"title":"わたしたちの地域の防災（1人1行のまとめ）","sheets":[{"id":"main","name":"地域の防災","rowLabels":{}}],"slides":slides}
json.dump(deck,open('assign-deck.json','w'),ensure_ascii=False)
