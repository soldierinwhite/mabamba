# shoot.sh id hour "opts" [q]
python tools/shot.py "http://localhost:8765/docs/index.html?dev&play&hour=$2&q=${4:-2}&only=ui,flora,scenery,player,$1" --size 1200x800 until:window.ready "js:await import('/tools/bot.js')" wait:.5 "js:await bot('$1',$3)" shot:shots/b-$1.png "js:await showShot()" wait:.3 shot:shots/p-$1.png "js:JSON.stringify(game.view.stats)"
