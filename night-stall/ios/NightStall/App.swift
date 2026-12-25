import UIKit
import WebKit

// 游戏本体是上一级目录的 index.html，打包时原样放进来；这里只管三件事：显示网页、把折痕位置告诉它、挡掉系统手势
@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ app: UIApplication, configurationForConnecting session: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let c = UISceneConfiguration(name: nil, sessionRole: session.role)
        c.delegateClass = SceneDelegate.self
        return c
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let w = UIWindow(windowScene: scene)
        w.rootViewController = GameController()
        w.makeKeyAndVisible()
        window = w
    }
}

final class GameController: UIViewController {
    private lazy var game = GameView { [weak self] in self?.setNeedsUpdateOfSupportedInterfaceOrientations() }
    override func loadView() { view = game }
    override func viewDidLoad() { super.viewDidLoad(); game.load() }
    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }
    // 食材盒贴着屏幕底边，往上拖时别被当成回桌面
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .all }
    // 直板手机和 Duo 外屏横过来太矮，摆不下摊子，只竖着玩；Duo 内屏随便转
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask {
        min(view.bounds.width, view.bounds.height) >= 500 ? .all : .portrait
    }
}

final class GameView: UIView, WKNavigationDelegate, WKScriptMessageHandler {
    private var web: WKWebView!
    private var ready = false
    private var roomy: Bool?
    private let sizeClassChanged: () -> Void

    init(sizeClassChanged: @escaping () -> Void) {
        self.sizeClassChanged = sizeClassChanged
        super.init(frame: .zero)
        backgroundColor = UIColor(named: "Night")
        let c = WKWebViewConfiguration()
        c.setURLSchemeHandler(Bundled(), forURLScheme: "stall")
        c.userContentController.add(Weak(self), name: "stall")
        #if DEBUG
        c.userContentController.addUserScript(WKUserScript(source: """
            addEventListener('error',e=>webkit.messageHandlers.stall.postMessage('JS 报错：'+e.message+' @'+e.lineno));
            """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        #endif
        web = WKWebView(frame: .zero, configuration: c)
        web.navigationDelegate = self
        web.isOpaque = false
        web.backgroundColor = .clear
        web.scrollView.isScrollEnabled = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.allowsLinkPreview = false
        #if DEBUG
        web.isInspectable = true
        #endif
        addSubview(web)
    }
    required init?(coder: NSCoder) { fatalError() }

    func load() { ready = false; web.load(URLRequest(url: URL(string: "stall://app/index.html")!)) }

    // 在这里读折痕，折痕变了系统会自动再调一次
    override func layoutSubviews() {
        super.layoutSubviews()
        web.frame = bounds
        let r = min(bounds.width, bounds.height) >= 500
        if r != roomy { roomy = r; sizeClassChanged() }
        sendLayout()
    }

    private func sendLayout() {
        guard ready else { return }
        var fold = "null", hole = "null"
        if #available(iOS 27.1, *),
           let f = reservedRegions(kind: .division, options: .includeInactive).first(where: { $0.frame.width > $0.frame.height }) {
            // 半折时让开整条折痕；摊平时只要中线
            let top = f.isActive ? f.frame.minY : f.frame.midY, bottom = f.isActive ? f.frame.maxY : f.frame.midY
            fold = "{top:\(top),bottom:\(bottom)}"
        }
        // Duo 的摄像头孔在右上角，不算进安全区，要另外让；灵动岛和刘海已经在安全区里了
        if #available(iOS 27.1, *),
           let o = reservedRegions(kind: .occlusion).first(where: { $0.frame.midX > bounds.midX && $0.frame.minY < 80 && $0.frame.maxY > safeAreaInsets.top + 1 }) {
            hole = "{left:\(o.frame.minX),bottom:\(o.frame.maxY)}"
        }
        let js = "nativeLayout({fold:\(fold),hole:\(hole)})"
        web.evaluateJavaScript(js)
        #if DEBUG
        print("STALL 窗口 \(bounds.size) 安全区 \(safeAreaInsets) \(js)")
        if #available(iOS 27.1, *) { reservedRegions(kind: .division, options: .includeInactive).forEach { print("STALL 折痕 \($0.frame) 启用 \($0.isActive)") }
            reservedRegions(kind: .occlusion).forEach { print("STALL 遮挡 \($0.frame) 边距 \($0.margins)") } }
        #endif
    }

    func webView(_ w: WKWebView, didFinish navigation: WKNavigation!) {
        ready = true
        sendLayout()
        #if DEBUG
        if let js = ProcessInfo.processInfo.environment["STALL_JS"] { web.evaluateJavaScript(js) }   // 测试用：开局直接跳到某一关
        #endif
    }
    // 系统内存紧张时可能单独杀掉网页，回来时重新打开，存档还在
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) {
        #if DEBUG
        print("STALL 网页进程被系统结束，重新打开")
        #endif
        load()
    }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        #if DEBUG
        print("STALL", m.body)
        #endif
    }
}

private final class Weak: NSObject, WKScriptMessageHandler {
    weak var target: GameView?
    init(_ t: GameView) { target = t }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) { target?.userContentController(c, didReceive: m) }
}

// 用固定的 stall:// 地址读包里的文件：存档跟着地址走，更新 app 也不丢
private final class Bundled: NSObject, WKURLSchemeHandler {
    func webView(_ w: WKWebView, start task: WKURLSchemeTask) {
        let name = task.request.url!.lastPathComponent
        guard let file = Bundle.main.url(forResource: name, withExtension: nil), let data = try? Data(contentsOf: file) else {
            task.didFailWithError(URLError(.fileDoesNotExist)); return
        }
        let type = name.hasSuffix(".js") ? "text/javascript" : "text/html"
        task.didReceive(URLResponse(url: task.request.url!, mimeType: type, expectedContentLength: data.count, textEncodingName: "utf-8"))
        task.didReceive(data)
        task.didFinish()
    }
    func webView(_ w: WKWebView, stop task: WKURLSchemeTask) {}
}
