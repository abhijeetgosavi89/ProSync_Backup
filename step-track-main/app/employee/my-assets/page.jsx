"use client";

import isAuth from "@/components/hooksandhoc/IsAuth";
import MyAssetsView from "@/app/components/MyAssetsView";

function MyAssetsPage() {
    return <MyAssetsView />;
}

export default isAuth(MyAssetsPage);
