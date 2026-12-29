#!/bin/bash
# 改完引擎跑一遍，四十秒上下。player 那组要真的 Chrome，机器上没有就自己跳过。bash tests/all.sh，或者只跑几组：bash tests/all.sh table code
# unit 查的是 dist/，先跑 uv run scripts/le.py bundle
cd "$(dirname "$0")" || exit 1
one() { out=$(node "$1/test.cjs" 2>&1); code=$?; echo "$1：$(echo "$out" | grep -v '^$' | tail -1 | cut -c1-200)"; [ $code = 0 ] || { echo "$out" | grep '失败\|没过\|Error\|✗' | head -5; exit 1; }; }
export -f one
printf '%s\n' ${@:-$(ls -d */ | tr -d /)} | xargs -P4 -I{} bash -c 'one {}'
