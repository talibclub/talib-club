package org.talibclub.app;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

import org.talibclub.app.auth.NativeGoogleAuthPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeGoogleAuthPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
