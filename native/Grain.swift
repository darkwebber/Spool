import AppKit
import SwiftUI

// Print the two paper layers once. Only the top sheet changes position.
private struct PaperNoise {
  static func sheet(_ seed: UInt32) -> CGImage {
    var state = seed
    let w = 420
    let h = 600
    var pixels = [UInt8](repeating: 0, count: w * h)
    for i in pixels.indices {
      state = state &* 1_664_525 &+ 1_013_904_223
      pixels[i] = UInt8(state >> 24)
    }
    let source = CGDataProvider(data: Data(pixels) as CFData)!
    return CGImage(
      width: w, height: h, bitsPerComponent: 8, bitsPerPixel: 8, bytesPerRow: w,
      space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGBitmapInfo(rawValue: 0),
      provider: source, decode: nil, shouldInterpolate: true, intent: .defaultIntent)!
  }
  static let base = sheet(417), loose = sheet(719)
}

struct DeskPaper: View {
  @Environment(\.accessibilityReduceMotion) var reduced
  @State private var visible = true
  var stir: Date
  var body: some View {
    ZStack {
      paper
      Image(decorative: PaperNoise.base, scale: 1).opacity(0.042)
      TimelineView(.animation(minimumInterval: 1.0 / 12, paused: reduced || !visible)) { tick in
        let t = tick.date.timeIntervalSinceReferenceDate * 2 * Double.pi / 23
        let age = max(0, tick.date.timeIntervalSince(stir))
        let bump = age < 0.85 ? 3.3 * sin(8 * age) * exp(-4 * age) : 0
        Image(decorative: PaperNoise.loose, scale: 1)
          .opacity(0.048)
          .offset(
            x: reduced ? 0 : 4 * sin(t) + bump, y: reduced ? 0 : 3 * cos(t) + sin(2 * t) - bump / 2)
      }
    }.onReceive(NotificationCenter.default.publisher(for: NSWindow.didBecomeKeyNotification)) {
      note in
      if note.object is Floater { visible = true }
    }.onReceive(NotificationCenter.default.publisher(for: NSWindow.didResignKeyNotification)) {
      note in
      if note.object is Floater { visible = false }
    }.allowsHitTesting(false).accessibilityHidden(true)
  }
}

struct DustMark: View {
  @Environment(\.accessibilityReduceMotion) var reduced
  @State private var taps = [Date]()
  @State private var start: Date?
  let stir: () -> Void
  private static let flecks: [CGPoint] = {
    var points = [CGPoint]()
    func bend(_ x: Double) -> Double { (x < 0 ? -1 : 1) * pow(abs(x), 0.38) }
    for i in 0..<72 {
      let a = Double(i) * Double.pi / 36
      points.append(CGPoint(x: 15 * bend(cos(a)), y: 11 * bend(sin(a))))
      if i % 2 == 0 {
        points.append(CGPoint(x: 6 + 2 * cos(a), y: -2 + 2 * sin(a)))
        points.append(CGPoint(x: -6 + 2 * cos(a), y: -2 + 2 * sin(a)))
      }
    }
    for x in stride(from: -4.0, through: 4, by: 0.5) {
      points.append(CGPoint(x: x, y: 6 - x * x / 8))
    }
    return points
  }()
  var body: some View {
    Button {
      guard !reduced, start == nil else { return }
      stir()
      let now = Date()
      taps.removeAll { now.timeIntervalSince($0) > 1.2 }
      taps.append(now)
      if taps.count == 3 {
        taps = []
        start = now
      }
    } label: {
      TimelineView(.animation(minimumInterval: 1.0 / 30, paused: start == nil || reduced)) { tick in
        let progress = start.map { max(0, tick.date.timeIntervalSince($0) / 1.88) } ?? 0
        let amount = reduced ? 0 : min(1, max(0, min(progress, 1 - progress) * 3.5))
        Mark().rotationEffect(.degrees(12 * sin(amount * .pi))).overlay {
          if amount > 0 {
            Canvas { g, size in
              g.translateBy(x: size.width / 2, y: size.height / 2)
              let spread = (1 - amount) * (1 - amount)
              let wink = max(0, 1 - abs(progress - 0.54) * 13)
              for (i, p) in Self.flecks.enumerated() {
                let a = Double(i) * 2.4
                let distance = spread * Double(18 + (i * 11) % 19)
                let y = p.x >= 4 && p.x <= 8 && abs(p.y + 2) <= 2.01 ? p.y - (p.y + 2) * wink : p.y
                let r = (0.95 + 0.23 * sin(a)) * (1 - 0.5 * spread)
                let box = CGRect(
                  x: p.x + distance * cos(a) - r, y: y + distance * sin(a) - r, width: r * 2,
                  height: r * 2)
                g.fill(Path(ellipseIn: box), with: .color(orange.opacity(amount)))
              }
            }.frame(width: 80, height: 80).offset(x: 134).allowsHitTesting(false)
          }
        }
      }.frame(width: 30, height: 30).contentShape(Rectangle())
    }.buttonStyle(.plain).accessibilityLabel("Spool · stir the grain")
      .task(id: start) {
        guard start != nil else { return }
        do {
          try await Task.sleep(for: .milliseconds(1880))
          start = nil
        } catch {}
      }
  }
}
