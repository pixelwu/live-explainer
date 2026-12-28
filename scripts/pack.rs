// Live Explainer v2 · 用 Rust 打包一门离线课。只用标准库，不解析 JSON，纯拼字符串。
//   rustc -O pack.rs && ./pack 引擎.js 课.lesson.json [配音包.json] > 课.html
// 要在自己的命令行里内嵌，把 pack() 抄走就行；引擎可以用 include_str!("../dist/live-explainer.js") 编进二进制。
//
// 配音包由你自己的合成服务产出，格式只有这一种（words 可省，引擎会拿标点去对静音）：
//   { "items": { "<台词原文>": { "audio": "<mp3/wav/ogg 的 base64，或网址>", "words": [[第几秒, 多长, "词"], …] } } }
// 键必须和剧本里的 say 一字不差（去掉首尾空白）；缺哪句，哪句就按字数估时，照样能放。
use std::{env, fs, io::Write, process::exit};

pub fn pack(engine: &str, lesson: &str, voice: Option<&str>) -> String {
    // JSON 里的 < 只可能出现在字符串中，换成 \u003c 意思不变，又不会把 <script> 提前关掉
    let json = |s: &str| s.trim().trim_start_matches('\u{feff}').replace('<', "\\u003c");
    let engine = engine.replace("</script", "<\\/script");
    let voice = voice.map_or("null".into(), json);
    format!(
        "<!doctype html>\n<html lang=\"zh-CN\"><head><meta charset=\"utf-8\">\
         <meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"></head><body>\n\
         <script>\n{engine}\n</script>\n<script>\nLE.play({},{{voice:{voice}}});\n</script>\n</body></html>\n",
        json(lesson)
    )
}

fn main() {
    let a: Vec<String> = env::args().skip(1).collect();
    if a.len() < 2 {
        eprintln!("用法：pack 引擎.js 课.lesson.json [配音包.json] > 课.html");
        exit(1);
    }
    let read = |p: &String| fs::read_to_string(p).unwrap_or_else(|e| { eprintln!("读不了 {p}：{e}"); exit(1) });
    let voice = a.get(2).map(read);
    let html = pack(&read(&a[0]), &read(&a[1]), voice.as_deref());
    std::io::stdout().write_all(html.as_bytes()).expect("写不出去");
}
