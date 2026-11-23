#!/usr/bin/env ruby
# index.html + css + js + demo image 를 하나의 HTML 파일로 묶습니다.
# 결과물: creep-chords.html (더블클릭으로 바로 실행)

require "pathname"

# 한국어 폴더 이름에서도 동작하도록 인코딩을 UTF-8로 고정
Encoding.default_external = Encoding::UTF_8
Encoding.default_internal = Encoding::UTF_8

ROOT = Pathname.new(File.expand_path(__dir__).force_encoding("UTF-8"))
SRC = ROOT.join("index.html")
OUT = ROOT.join("creep-chords.html")

html = SRC.read(encoding: "UTF-8")

# 외부 CSS를 <style>로
html = html.sub(
  %r{<link rel="stylesheet" href="css/style\.css" />},
  "<style>\n#{ROOT.join('css/style.css').read(encoding: 'UTF-8')}\n</style>"
)

# 로컬 스크립트를 인라인으로 (CDN 스크립트는 그대로 둡니다)
%w[config demo-image chords keypoints gestures smoothing depth audio renderer hud main].each do |name|
  code = ROOT.join("js/#{name}.js").read(encoding: "UTF-8")
  html = html.sub(
    %r{<script src="js/#{name}\.js"></script>},
    "<script>\n#{code}\n</script>"
  )
end

raise "외부 CSS/JS가 남아 있습니다" if html.include?('href="css/style.css"') || html.include?('src="js/')

OUT.write(html, encoding: "UTF-8")
puts "생성 완료: #{OUT} (#{(OUT.size / 1024.0).round(1)} KB)"
