import AppKit
import ApplicationServices

// No keyboard monitor, field values, clipboard, window names or document paths.
let workspace = NSWorkspace.shared
func emit(_ object: [String: Any]) {
  guard let bytes = try? JSONSerialization.data(withJSONObject: object) else { return }
  FileHandle.standardOutput.write(bytes + Data([10]))
}
let apps = workspace.runningApplications.filter {
  $0.activationPolicy == .regular && $0.bundleIdentifier != nil
}
if CommandLine.arguments.contains("--prompt") {
  emit([
    "trusted": AXIsProcessTrustedWithOptions(["AXTrustedCheckOptionPrompt": true] as CFDictionary)
  ])
  exit(0)
}
if CommandLine.arguments.contains("--list") {
  emit([
    "trusted": AXIsProcessTrusted(),
    "apps": apps.map {
      ["id": $0.bundleIdentifier!, "name": $0.localizedName ?? $0.bundleIdentifier!]
    },
  ])
  exit(0)
}
let allowed = Set(CommandLine.arguments.dropFirst())
guard !allowed.isEmpty, AXIsProcessTrusted() else { exit(2) }
let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
item.button?.title = "● Spool"
let menu = NSMenu()
menu.addItem(
  withTitle: "Office recording · stop", action: #selector(NSApplication.terminate(_:)),
  keyEquivalent: ""
).target = app
item.menu = menu
@MainActor func attr(_ element: AXUIElement, _ key: String) -> CFTypeRef? {
  var value: CFTypeRef?
  guard AXUIElementCopyAttributeValue(element, key as CFString, &value) == .success else {
    return nil
  }
  return value
}
@MainActor func element(_ node: AXUIElement, _ key: String) -> AXUIElement? {
  guard let value = attr(node, key), CFGetTypeID(value) == AXUIElementGetTypeID() else {
    return nil
  }
  return (value as! AXUIElement)
}
@MainActor func role(_ node: AXUIElement) -> String {
  attr(node, kAXRoleAttribute) as? String ?? "AXUnknown"
}
@MainActor func path(_ node: AXUIElement) -> String? {
  var parts = [String]()
  var next: AXUIElement? = node
  while let field = next, parts.count < 6 {
    let kind = role(field)
    if attr(field, kAXSubroleAttribute) as? String == "AXSecureTextField" { return nil }
    var label = String(kind.dropFirst(2))
    if ["AXButton", "AXCheckBox", "AXMenuItem", "AXRadioButton", "AXTab"].contains(kind),
      let title = attr(field, kAXTitleAttribute) as? String, title.count <= 48,
      title.range(
        of: #"(?i)password|secret|token|keychain|@|[a-z0-9]{20}|[0-9]{5}"#, options: .regularExpression)
        == nil
    {
      label += " " + title.replacingOccurrences(of: "\n", with: " ")
    }
    parts.append(label)
    if kind == "AXWindow" { break }
    next = element(field, kAXParentAttribute)
  }
  return parts.reversed().joined(separator: " › ")
}
var current: pid_t = -1
var focused: AXUIElement?
var observer: AXObserver?
var lastEdit = Date.distantPast
@MainActor func send(_ kind: String, _ detail: String) {
  guard let front = workspace.frontmostApplication, front.processIdentifier == current,
    allowed.contains(front.bundleIdentifier ?? "")
  else { return }
  emit([
    "kind": kind, "app": front.localizedName ?? "App", "detail": detail,
    "time": Int(Date().timeIntervalSince1970 * 1000),
  ])
}
@MainActor func detach() {
  if let o = observer {
    CFRunLoopRemoveSource(CFRunLoopGetMain(), AXObserverGetRunLoopSource(o), .commonModes)
  }
  observer = nil
  focused = nil
}
@MainActor func sample() {
  guard let front = workspace.frontmostApplication, allowed.contains(front.bundleIdentifier ?? "")
  else {
    if current > 0 {
      emit([
        "kind": "away", "app": "Office", "detail": "Left selected apps",
        "time": Int(Date().timeIntervalSince1970 * 1000),
      ])
    }
    current = -1
    detach()
    return
  }
  let root = AXUIElementCreateApplication(front.processIdentifier)
  AXUIElementSetMessagingTimeout(root, 0.15)
  if current != front.processIdentifier {
    current = front.processIdentifier
    send("switch", "Entered app")
    detach()
  }
  let field = element(root, kAXFocusedUIElementAttribute)
  if let old = focused, let new = field, CFEqual(old, new) { return }
  detach()
  focused = field
  guard let target = field, let detail = path(target) else { return }
  send("focus", detail)
  guard ["AXTextArea", "AXTextField", "AXComboBox"].contains(role(target)) else { return }
  AXObserverCreate(
    current,
    { _, changed, _, _ in
      MainActor.assumeIsolated {
        guard let field = focused, CFEqual(field, changed), Date().timeIntervalSince(lastEdit) > 3,
          let detail = path(field)
        else { return }
        lastEdit = Date()
        send("edit", detail)
      }
    }, &observer)
  if let o = observer {
    AXObserverAddNotification(o, target, kAXValueChangedNotification as CFString, nil)
    CFRunLoopAddSource(CFRunLoopGetMain(), AXObserverGetRunLoopSource(o), .commonModes)
  }
}
let monitor = NSEvent.addGlobalMonitorForEvents(matching: [.leftMouseDown, .rightMouseDown]) {
  event in
  guard let point = event.cgEvent?.location else { return }
  MainActor.assumeIsolated {
    guard current > 0,
      workspace.frontmostApplication?.processIdentifier == current
    else { return }
    var hit: AXUIElement?
    let root = AXUIElementCreateApplication(current)
    AXUIElementSetMessagingTimeout(root, 0.15)
    guard AXUIElementCopyElementAtPosition(root, Float(point.x), Float(point.y), &hit) == .success,
      let node = hit, role(node) != "AXMenuBar", let detail = path(node)
    else { return }
    send("click", detail)
  }
}
guard monitor != nil else { exit(3) }
let parent = getppid()
@MainActor final class Sampler: NSObject {
  @objc func tick() {
    if getppid() != parent || !AXIsProcessTrusted() { exit(0) }
    sample()
  }
}
Timer.scheduledTimer(
  timeInterval: 0.45, target: Sampler(), selector: #selector(Sampler.tick), userInfo: nil,
  repeats: true)
emit(["ready": true])
app.run()
