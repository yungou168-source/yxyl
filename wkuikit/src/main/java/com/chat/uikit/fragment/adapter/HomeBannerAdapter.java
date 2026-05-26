package com.chat.uikit.fragment.adapter;

import android.text.TextUtils;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.recyclerview.widget.RecyclerView;

import com.bumptech.glide.Glide;
import com.bumptech.glide.load.resource.drawable.DrawableTransitionOptions;
import com.chat.uikit.R;
import com.chat.uikit.databinding.ItemHomeBannerBinding;
import com.chat.uikit.home.entity.HomeContentRsp;

import java.util.ArrayList;
import java.util.List;

public class HomeBannerAdapter extends RecyclerView.Adapter<HomeBannerAdapter.BannerViewHolder> {

    public interface OnBannerClickListener {
        void onBannerClick(int position, HomeContentRsp.BannerItem banner);
    }

    public static class BannerData {
        public final int iconRes;
        public final String title;
        public final String description;
        public final String coverUrl;
        public final Integer jump_type;
        public final String route;

        public BannerData(int iconRes, String title, String description, String coverUrl, Integer jump_type, String route) {
            this.iconRes = iconRes;
            this.title = title;
            this.description = description;
            this.coverUrl = coverUrl;
            this.jump_type = jump_type;
            this.route = route;
        }

        public static BannerData fromEntity(HomeContentRsp.BannerItem item, int fallbackRes) {
            String imgUrl = item.getCover();
            if (!TextUtils.isEmpty(imgUrl)) {
                return new BannerData(fallbackRes,
                        TextUtils.isEmpty(item.getTitle()) ? "" : item.getTitle(),
                        TextUtils.isEmpty(item.getDescription()) ? "" : item.getDescription(),
                        imgUrl,
                        item.getJump_type(),
                        item.getRoute());
            }
            return new BannerData(fallbackRes,
                    TextUtils.isEmpty(item.getTitle()) ? "" : item.getTitle(),
                    TextUtils.isEmpty(item.getDescription()) ? "" : item.getDescription(),
                    null,
                    item.getJump_type(),
                    item.getRoute());
        }
    }

    private final List<BannerData> data = new ArrayList<>();
    private final int fallbackRes;
    private View anchorView;
    private final Runnable notifyRunnable = this::doNotify;
    private OnBannerClickListener clickListener;
    private List<HomeContentRsp.BannerItem> bannerItems;

    public void setOnBannerClickListener(OnBannerClickListener listener) {
        this.clickListener = listener;
    }

    public HomeBannerAdapter() {
        this(R.mipmap.ic_logo);
    }

    public HomeBannerAdapter(int fallbackRes) {
        this.fallbackRes = fallbackRes;
    }

    public void setData(List<HomeContentRsp.BannerItem> banners) {
        data.clear();
        this.bannerItems = banners;
        if (banners != null && !banners.isEmpty()) {
            for (HomeContentRsp.BannerItem item : banners) {
                if (item != null) {
                    data.add(BannerData.fromEntity(item, fallbackRes));
                }
            }
        } else {
            setDefaultData();
            this.bannerItems = null;
        }
        if (anchorView != null) {
            anchorView.postOnAnimation(notifyRunnable);
        } else {
            notifyDataSetChanged();
        }
    }

    private void doNotify() {
        notifyDataSetChanged();
    }

    private void setDefaultData() {
        data.add(new BannerData(R.mipmap.ic_logo, "数字身份卡", "管理我的数字身份", null, null, null));
        data.add(new BannerData(R.mipmap.ic_logo, "铂金期货", "查看实时行情数据", null, null, null));
        data.add(new BannerData(R.mipmap.ic_logo, "客服中心", "获取人工客服帮助", null, null, null));
    }

    @NonNull
    @Override
    public BannerViewHolder onCreateViewHolder(@NonNull ViewGroup parent, int viewType) {
        ItemHomeBannerBinding binding = ItemHomeBannerBinding.inflate(
                LayoutInflater.from(parent.getContext()), parent, false);
        if (anchorView == null) {
            anchorView = binding.getRoot();
        }
        return new BannerViewHolder(binding);
    }

    @Override
    public void onBindViewHolder(@NonNull BannerViewHolder holder, int position) {
        BannerData item = data.get(position);
        holder.binding.titleTv.setText(item.title);
        holder.binding.descTv.setText(item.description);

        if (!TextUtils.isEmpty(item.coverUrl)) {
            holder.binding.bannerBgIv.setVisibility(View.VISIBLE);
            holder.binding.iconIv.setVisibility(View.GONE);
            holder.binding.titleTv.setVisibility(View.GONE);
            holder.binding.descTv.setVisibility(View.GONE);
            Glide.with(holder.itemView.getContext())
                    .load(item.coverUrl)
                    .transition(DrawableTransitionOptions.withCrossFade())
                    .centerCrop()
                    .into(holder.binding.bannerBgIv);
        } else {
            holder.binding.bannerBgIv.setVisibility(View.GONE);
            holder.binding.iconIv.setVisibility(View.VISIBLE);
            holder.binding.titleTv.setVisibility(View.VISIBLE);
            holder.binding.descTv.setVisibility(View.VISIBLE);
            holder.binding.iconIv.setImageResource(item.iconRes);
        }

        holder.itemView.setOnClickListener(v -> {
            if (clickListener != null && bannerItems != null && position >= 0 && position < bannerItems.size()) {
                clickListener.onBannerClick(position, bannerItems.get(position));
            }
        });
    }

    @Override
    public int getItemCount() {
        return data.isEmpty() ? 0 : data.size();
    }

    public static class BannerViewHolder extends RecyclerView.ViewHolder {
        public final ItemHomeBannerBinding binding;

        BannerViewHolder(@NonNull ItemHomeBannerBinding binding) {
            super(binding.getRoot());
            this.binding = binding;
        }
    }
}
