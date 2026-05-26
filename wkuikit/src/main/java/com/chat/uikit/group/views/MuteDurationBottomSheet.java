package com.chat.uikit.group.views;

import android.app.Dialog;
import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.widget.TextView;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;

import com.chat.uikit.R;
import com.google.android.material.bottomsheet.BottomSheetDialogFragment;

public class MuteDurationBottomSheet extends BottomSheetDialogFragment {

    public interface OnDurationSelectedListener {
        void onDurationSelected(int muteKey);
    }

    @Nullable
    private OnDurationSelectedListener listener;

    public void setOnDurationSelectedListener(@Nullable OnDurationSelectedListener listener) {
        this.listener = listener;
    }

    @NonNull
    @Override
    public Dialog onCreateDialog(@Nullable Bundle savedInstanceState) {
        Dialog dialog = super.onCreateDialog(savedInstanceState);
        View view = LayoutInflater.from(requireContext())
                .inflate(R.layout.bottom_sheet_mute_duration, null, false);
        setupListeners(view);
        return createDialogWithCustomView(dialog, view);
    }

    private void setupListeners(View view) {
        view.findViewById(R.id.mute5min).setOnClickListener(v -> {
            dismiss();
            if (listener != null) listener.onDurationSelected(1);
        });
        view.findViewById(R.id.mute15min).setOnClickListener(v -> {
            dismiss();
            if (listener != null) listener.onDurationSelected(2);
        });
        view.findViewById(R.id.mute1hour).setOnClickListener(v -> {
            dismiss();
            if (listener != null) listener.onDurationSelected(3);
        });
        view.findViewById(R.id.mute24hour).setOnClickListener(v -> {
            dismiss();
            if (listener != null) listener.onDurationSelected(4);
        });
        view.findViewById(R.id.muteForever).setOnClickListener(v -> {
            dismiss();
            if (listener != null) listener.onDurationSelected(-1);
        });
    }

    private Dialog createDialogWithCustomView(Dialog dialog, View view) {
        dialog.setContentView(view);
        return dialog;
    }
}
