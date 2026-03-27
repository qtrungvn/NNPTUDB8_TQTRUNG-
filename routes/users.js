var express = require("express");
var router = express.Router();
let path = require('path')
let crypto = require('crypto')
let exceljs = require('exceljs')
let { checkLogin, CheckPermission } = require('../utils/authHandler')
let {
    userCreateValidator,
    userUpdateValidator,
    handleResultValidator
} = require('../utils/validatorHandler')
let { uploadExcel } = require('../utils/upload')
let { sendAccountPasswordMail } = require('../utils/senMailHandler')
let userController = require("../controllers/users");
let userModel = require("../schemas/users");
let roleModel = require("../schemas/roles");

function generateRandomPassword(length = 16) {
    let characters = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*'
    let password = ''
    let randomBytes = crypto.randomBytes(length * 2)
    for (let index = 0; password.length < length; index++) {
        password += characters[randomBytes[index] % characters.length]
    }
    return password
}

function normalizeCellValue(value) {
    if (value === null || value === undefined) {
        return ""
    }
    if (typeof value === "object") {
        if (value.text) {
            return String(value.text).trim()
        }
        if (value.richText) {
            return value.richText.map(item => item.text).join('').trim()
        }
        if (value.result) {
            return String(value.result).trim()
        }
    }
    return String(value).trim()
}

async function readWorksheetFromFile(filePath) {
    let workbook = new exceljs.Workbook();
    let ext = path.extname(filePath).toLowerCase();
    if (ext === '.csv') {
        await workbook.csv.readFile(filePath);
    } else {
        await workbook.xlsx.readFile(filePath);
    }
    return workbook.worksheets[0];
}

function getHeaderMap(worksheet) {
    let headerMap = new Map()
    let headers = worksheet.getRow(1)
    for (let column = 1; column <= headers.cellCount; column++) {
        let headerName = normalizeCellValue(headers.getCell(column).value).toLowerCase()
        if (headerName) {
            headerMap.set(headerName, column)
        }
    }
    return headerMap
}

function sleep(milliseconds) {
    return new Promise(resolve => setTimeout(resolve, milliseconds))
}

router.get("/", checkLogin, CheckPermission("ADMIN"), async function (req, res, next) {
    let users = await userController.GetAllUser();
    res.send(users);
});

router.get("/:id", async function (req, res, next) {
    try {
        let result = await userModel.find({ _id: req.params.id, isDeleted: false })
        if (result.length > 0) {
            res.send(result);
        }
        else {
            res.status(404).send({ message: "id not found" });
        }
    } catch (error) {
        res.status(404).send({ message: "id not found" });
    }
});

router.post("/", userCreateValidator, handleResultValidator, async function (req, res, next) {
    try {
        let newItem = userController.CreateAnUser(
            req.body.username,
            req.body.password,
            req.body.email,
            req.body.role,
            req.body.fullName,
            req.body.avatarUrl,
            req.body.status,
            req.body.loginCount
        )
        await newItem.save();

        let saved = await userModel.findById(newItem._id)
        res.send(saved);
    } catch (err) {
        res.status(400).send({ message: err.message });
    }
});

router.post("/import", checkLogin, CheckPermission("ADMIN"), uploadExcel.single("file"), async function (req, res, next) {
    if (!req.file) {
        return res.status(400).send({ message: "file khong duoc de trong" });
    }

    let userRole = await roleModel.findOne({
        name: { $regex: /^user$/i },
        isDeleted: false
    });

    if (!userRole) {
        return res.status(400).send({ message: "khong tim thay role user" });
    }

    try {
        let pathFile = path.join(__dirname, "../uploads", req.file.filename);
        let worksheet = await readWorksheetFromFile(pathFile);
        let headerMap = getHeaderMap(worksheet);
        let usernameColumn = headerMap.get("username");
        let emailColumn = headerMap.get("email");

        if (!usernameColumn || !emailColumn) {
            return res.status(400).send({
                message: "file phai co 2 cot username va email o dong dau tien"
            });
        }

        let result = [];
        for (let row = 2; row <= worksheet.rowCount; row++) {
            let currentRow = worksheet.getRow(row);
            let username = normalizeCellValue(currentRow.getCell(usernameColumn).value);
            let email = normalizeCellValue(currentRow.getCell(emailColumn).value).toLowerCase();

            if (!username && !email) {
                continue;
            }

            if (!username || !email) {
                result.push({
                    row,
                    username,
                    email,
                    success: false,
                    message: "username va email khong duoc de trong"
                });
                continue;
            }

            let existedUser = await userModel.findOne({
                $or: [{ username }, { email }],
                isDeleted: false
            });

            if (existedUser) {
                result.push({
                    row,
                    username,
                    email,
                    success: false,
                    message: "username hoac email da ton tai"
                });
                continue;
            }

            let plainPassword = generateRandomPassword(16);

            try {
                let newUser = userController.CreateAnUser(
                    username,
                    plainPassword,
                    email,
                    userRole._id,
                    "",
                    undefined,
                    true,
                    0
                );
                await newUser.save();

                let mailStatus = "sent";
                try {
                    await sendAccountPasswordMail(email, username, plainPassword);
                } catch (mailError) {
                    mailStatus = `failed: ${mailError.message}`;
                } finally {
                    if (process.env.MAILTRAP_USER && process.env.MAILTRAP_PASS) {
                        await sleep(1200);
                    }
                }

                result.push({
                    row,
                    username,
                    email,
                    role: userRole.name,
                    success: true,
                    mailStatus
                });
            } catch (error) {
                result.push({
                    row,
                    username,
                    email,
                    success: false,
                    message: error.message
                });
            }
        }

        res.send({
            message: "import user hoan tat",
            total: result.length,
            created: result.filter(item => item.success).length,
            failed: result.filter(item => !item.success).length,
            result
        });
    } catch (error) {
        res.status(400).send({ message: error.message });
    }
});

router.put("/:id", userUpdateValidator, handleResultValidator, async function (req, res, next) {
    try {
        let id = req.params.id;
        let updatedItem = await userModel.findByIdAndUpdate(id, req.body, { new: true });

        if (!updatedItem)
            return res.status(404).send({ message: "id not found" });
        let populated = await userModel.findById(updatedItem._id)
        res.send(populated);
    } catch (err) {
        res.status(400).send({ message: err.message });
    }
});

router.delete("/:id", async function (req, res, next) {
    try {
        let id = req.params.id;
        let updatedItem = await userModel.findByIdAndUpdate(
            id,
            { isDeleted: true },
            { new: true }
        );
        if (!updatedItem) {
            return res.status(404).send({ message: "id not found" });
        }
        res.send(updatedItem);
    } catch (err) {
        res.status(400).send({ message: err.message });
    }
});

module.exports = router;
