import ForumPage from "../ForumPage";

export const metadata = {
    title: "Feedback & Ideas | PROSync",
    description: "Feedback & Ideas post",
};

/** Shareable link to one post: /super-admin/forum/<id> */
export default async function Page({ params }) {
    const { id } = await params;
    return <ForumPage postId={/^[a-f0-9]{24}$/i.test(id || "") ? id : "000000000000000000000000"} />;
}
