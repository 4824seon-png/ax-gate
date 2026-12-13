"""src/ 폴더를 Lambda 배포용 zip(build/function.zip)으로 묶는다. 경로 구분자는 항상 '/'."""
import pathlib
import zipfile

root = pathlib.Path(__file__).resolve().parent.parent
src = root / "src"
out = root / "build" / "function.zip"
out.parent.mkdir(exist_ok=True)

with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for p in sorted(src.rglob("*")):
        if p.is_file():
            info = zipfile.ZipInfo(p.relative_to(src).as_posix(), date_time=(2026, 1, 1, 0, 0, 0))
            info.external_attr = 0o644 << 16
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, p.read_bytes())

print(f"{out} ({out.stat().st_size} bytes)")
