// The library's own types clash with React 19, so only the parts we use are declared here.
import type { ForwardRefExoticComponent, RefAttributes } from 'react'; import { WebView } from 'react-native-webview'; import type { IOSWebViewProps } from 'react-native-webview/lib/WebViewTypes';
export type WebRef = WebView; export const Web = WebView as unknown as ForwardRefExoticComponent<Partial<IOSWebViewProps> & { setSupportMultipleWindows?: boolean; domStorageEnabled?: boolean } & RefAttributes<WebView>>;
