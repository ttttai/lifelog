import { z } from "zod";

// zodは、型を作るときにevalを使えるかを試す。画面のCSP（public/_headers）で止められるので、
// 試さないようにする。型を作るモジュールより先に読み込む。
z.config({ jitless: true });
