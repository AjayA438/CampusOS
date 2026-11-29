/**
 * ============================================================================
 *  CAMPUSOS — FILE 1 OF 12: THE FRONT DOOR
 * ============================================================================
 *
 *  PLAIN ENGLISH: This is the very first file the app runs when it starts.
 *  Think of it as the front door of a building — it doesn't do much itself,
 *  it just points everyone at the real content (App.js).
 *
 *  THE JOURNEY BEGINS HERE:
 *
 *      index.js  ──►  App.js  ──►  AuthContext  ──►  api.js  ──►  SERVER
 *      (this file)     (providers)   (boot/login)     (fetch)     (Express)
 *
 *  Two things happen below:
 *
 *  1. `import 'react-native-gesture-handler'`
 *     This import MUST be the very first line. It installs the library that
 *     handles swipe/touch gestures (the sliding side-menu uses it). Because
 *     ES imports run in order, putting it first guarantees the gesture system
 *     is ready before ANY other code touches the screen. If you move it
 *     down, you get the classic error:
 *       "react-native-gesture-handler did not initialize yet"
 *
 *  2. `registerRootComponent(App)`
 *     Expo's way of saying "App.js is the root of this app". It wires the
 *     React component tree into whatever platform you're on:
 *       • web    → attaches to the <div id="root"> in index.html
 *       • android/ios → attaches to the native activity/window
 *     Plain React would use ReactDOM.render / AppRegistry directly;
 *     Expo hides those differences behind this one function.
 */
import 'react-native-gesture-handler';
import { registerRootComponent } from 'expo';
import App from './App';

// Hand our root component to Expo. From here, React takes over:
// it renders <App/> and re-renders it every time state changes.
registerRootComponent(App);
