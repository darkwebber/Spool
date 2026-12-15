import AppKit

let dir = URL(fileURLWithPath: CommandLine.arguments[1])
for size in [16, 32, 128, 256, 512] {
  for scale in [1, 2] {
    let side = size * scale
    let bmp = NSBitmapImageRep(
      bitmapDataPlanes: nil, pixelsWide: side, pixelsHigh: side, bitsPerSample: 8,
      samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
      bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bmp)
    let t = NSAffineTransform()
    t.scale(by: CGFloat(side) / 1024)
    t.concat()
    let body = NSBezierPath(
      roundedRect: NSRect(x: 88, y: 88, width: 848, height: 848), xRadius: 196, yRadius: 196)
    NSGradient(
      starting: NSColor(red: 1, green: 0.48, blue: 0.22, alpha: 1),
      ending: NSColor(red: 0.94, green: 0.26, blue: 0.055, alpha: 1))!.draw(in: body, angle: -90)
    let rotate = NSAffineTransform()
    rotate.translateX(by: 512, yBy: 512)
    rotate.rotate(byDegrees: 32)
    rotate.concat()
    NSColor(red: 1, green: 0.985, blue: 0.936, alpha: 1).setStroke()
    for i in -1...1 {
      let ring = NSBezierPath(
        ovalIn: NSRect(x: CGFloat(i) * 123 - 123, y: -266, width: 246, height: 532))
      ring.lineWidth = 54
      ring.stroke()
    }
    NSGraphicsContext.restoreGraphicsState()
    let name = "icon_\(size)x\(size)" + (scale == 2 ? "@2x" : "") + ".png"
    try bmp.representation(using: .png, properties: [:])!.write(
      to: dir.appendingPathComponent(name))
  }
}
