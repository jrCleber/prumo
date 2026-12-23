package br.app.prumo;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle state) {
        registerPlugin(PrumoPlugin.class);
        registerPlugin(DevicePlugin.class);
        registerPlugin(AuthPlugin.class);
        registerPlugin(UpdatesPlugin.class);
        super.onCreate(state);
        getBridge().getWebView().getSettings().setAllowFileAccess(false);
        getBridge().getWebView().getSettings().setAllowContentAccess(false);
    }
}
