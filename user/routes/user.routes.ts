import { Router } from "express";
import { create, login, me, userList } from "../controller/user.controller.ts";
import { isAuthorize } from "../../middleware/verifyjwt.ts";

export const userRouter = Router();

userRouter.post("/", create);
userRouter.post("/login", login);
userRouter.get("/", isAuthorize, userList);
userRouter.get("/me", isAuthorize, me);
