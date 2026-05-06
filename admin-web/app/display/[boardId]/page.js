import { redirect } from "next/navigation";

export default function DisplayBoardRedirectPage({ params }) {
	const boardId = typeof params?.boardId === "string" ? params.boardId : "main-board";
	if (boardId === "main-board") {
		redirect("/main-board");
		return;
	}
	redirect(`/y/2/${boardId}`);
}
