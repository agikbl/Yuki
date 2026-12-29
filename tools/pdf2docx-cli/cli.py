import sys
import os

def main():
    if len(sys.argv) < 3:
        print("Usage: pdf2docx-cli <input_pdf> <output_docx>", file=sys.stderr)
        sys.exit(1)

    input_pdf = os.path.abspath(sys.argv[1])
    output_docx = os.path.abspath(sys.argv[2])

    if not os.path.exists(input_pdf):
        print(f"Error: Input file does not exist: {input_pdf}", file=sys.stderr)
        sys.exit(1)

    try:
        from pdf2docx import Converter
        cv = Converter(input_pdf)
        cv.convert(output_docx)
        cv.close()
        print("SUCCESS")
    except Exception as e:
        import traceback
        traceback.print_exc(file=sys.stderr)
        sys.exit(1)

if __name__ == '__main__':
    main()

