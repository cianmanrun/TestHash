"""Run end-to-end tests with a fresh loopback server or --remote for Pages."""
from pathlib import Path
import runpy
runpy.run_path(str(Path(__file__).parent/'tests'/'browser.py'),run_name='__main__')
