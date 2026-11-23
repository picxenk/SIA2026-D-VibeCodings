#!/usr/bin/env ruby
# love.html + css + js + SVG 손 모양을 하나의 HTML 파일로 묶습니다.
# 결과물: 사랑해.html (더블클릭으로 바로 실행)

require "pathname"
require "base64"

Encoding.default_external = Encoding::UTF_8
Encoding.default_internal = Encoding::UTF_8

ROOT = Pathname.new(File.expand_path(__dir__).force_encoding("UTF-8"))
SRC = ROOT.join("love.html")
OUT = ROOT.join("사랑해.html")

html = SRC.read(encoding: "UTF-8")

# 외부 CSS 인라인
%w[css/style.css css/love.css].each do |path|
  css = ROOT.join(path).read(encoding: "UTF-8")
  html = html.sub(%r{<link rel="stylesheet" href="#{Regexp.escape(path)}" />}, "<style>\n#{css}\n</style>")
end

# 로컬 스크립트 인라인
%w[
  config keypoints gestures smoothing chords love-chords signs audio renderer love-main
].each do |name|
  code = ROOT.join("js/#{name}.js").read(encoding: "UTF-8")
  html = html.sub(
    %r{<script src="js/#{name}\.js"></script>},
    "<script>\n#{code}\n</script>"
  )
end

# SVG 손 모양을 data URI로 (img src + JS 문자열 모두 치환)
%w[sign-i sign-l sign-y].each do |name|
  svg = ROOT.join("assets/#{name}.svg").read(encoding: "UTF-8")
  data = "data:image/svg+xml;base64,#{Base64.strict_encode64(svg)}"
  html = html.gsub("assets/#{name}.svg", data)
end

raise "외부 CSS/JS가 남아 있습니다" if html.include?("css/style.css") || html.include?("css/love.css") || html.match?(/src="js\//)

OUT.write(html, encoding: "UTF-8")
puts "생성 완료: #{OUT} (#{(OUT.size / 1024.0).round(1)} KB)"
