import React, { useState, useEffect } from 'react';
import HomeButton from '../components/HomeButton';
import { generateMsa, computeDca, mapResidues, generateContacts, uploadMsa, uploadPDB } from '../backend/api';
import MSAInput from '../components/MSAInput';
import PDBInput from '../components/PDBInput';
import MFDCASettings from '../components/MFDCASettings';
import { ThemeProvider } from '@mui/material/styles';
import UnifiedTopBar from '../components/UnifiedTopBar';
import theme from '../theme';
import {
  Box,
  Button,
  Select,
  Tooltip,
  MenuItem,
  Slider
} from '@mui/material';
import AdvancedSettings from '../components/AdvancedSettings';
import PDBSettings from '../components/PDBSettings';


const CoevolvingPairs = () => {
  const prefersDarkScheme = window.matchMedia('(prefers-color-scheme: dark)');
  const defaultTheta = '0.2'; //Cast to numbers ar submit
  const defaultMaxGaps = 20;
  const [selectedFileTypes, setSelectedFileTypes] = useState({ MSA: false, Seed: true }); // Use object to track file types
  const [selectedPDBTypes, setSelectedPDBTypes] = useState({ PDB: false, CIF: true });
  const [inputMSA, setInputMSA] = useState('');
  const [inputFile, setInputFile] = useState(null);
  const [inputPDBID, setInputPDBID] = useState('');
  const [inputPDBFile, setInputPDBFile] = useState(null);
  const [chain1, setChain1] = useState('');
  const [chain2, setChain2] = useState('');
  const [isAuthChain, setIsAuthChain] = useState(true);
  const [isAuthResidue, setIsAuthResidue] = useState(true);
  const [maxContGaps, setMaxContGaps] = useState(defaultMaxGaps);
  const [ECutoff, setECutoff] = useState('');
  const [distThresh, setDistThresh] = useState('8')
  const [caOnly, setCaOnly] = useState(false)
  const [theta, setTheta] = useState(defaultTheta);
  const [analysisMethod, setAnalysisMethod] = useState('mfDCA');
  const isValidNumber = (val) => val.toString().trim() !== '' && !isNaN(Number(val));

  const [submitError, setSubmitError] = useState('');

  const getSeedError = (seed) => {
    const lines = seed.split('\n').map((line) => line.trim()).filter((line) => line !== '');
    if (lines.length === 0) return '';
    if (!lines[0].startsWith('>') || lines[0].length === 1) return 'Seed must be in FASTA format, starting with a header line such as >my_protein.';
    if (lines.slice(1).some((line) => line.startsWith('>'))) return 'Seed must be a single FASTA record. Use Full MSA for alignments.';
    const sequence = lines.slice(1).join('');
    if (sequence === '') return 'Seed contains no sequence.';
    if (!/^[A-Za-z]+$/.test(sequence)) return 'Seed sequence may only contain amino acid letters.';
    if (sequence.length > 700) return `Seed sequence must be at most 700 residues (got ${sequence.length}).`;
    return '';
  };
  const seedError = selectedFileTypes.Seed ? getSeedError(inputMSA) : '';
  // E only applies to seed searches; blank means pyhmmer's default.
  const eCutoffError = selectedFileTypes.Seed && ECutoff !== '' && !(Number(ECutoff) > 0)
    ? 'E-value must be a positive number, e.g. 0.001 or 1e-10.' : '';

  const isFormValid =
    seedError === '' &&
    (inputMSA.trim() !== '' || inputFile !== null) &&
    (inputPDBID.trim() !== '' || inputPDBFile !== null) &&
    chain1.trim() !== '' &&
    distThresh.trim() !== '' &&
    theta.toString().trim() !== '' &&
    analysisMethod.trim() !== '' &&
    isValidNumber(distThresh) &&
    eCutoffError === '';



  const handleFileTypeChange = (type) => {
    setSelectedFileTypes((prev) => ({
      ...prev,
      MSA: type === 'MSA' ? true : false,
      Seed: type === 'Seed' ? true : false,
    }));
  };
  const handlePDBChange = (type) => {
    setSelectedPDBTypes((prev) => ({
      ...prev,
      PDB: type === 'PDB' ? true : false,
      CIF: type === 'CIF' ? true : false,
    }));
  };

  const handleInputMSAChange = (event) => {
    if (selectedFileTypes.Seed) {
      setInputMSA(event.target.value
        .split('\n')
        .map((line) => (line.trim().startsWith('>') ? line : line.toUpperCase()))
        .join('\n'));

    }
    else setInputFile(event.target.files[0]);

  };

  const handleInputPDBChange = (event) => {
    const pdbFile = event.target.files ? event.target.files[0] : null;
    if (pdbFile) {
      setInputPDBFile(pdbFile);
      const extension = pdbFile.name.split('.').pop().toLowerCase();
      if (['cif', 'mmcif'].includes(extension)) handlePDBChange('CIF');
      else if (['pdb', 'ent'].includes(extension)) handlePDBChange('PDB');
      setInputPDBID('');
    }
    else {
      setInputPDBID(event.target.value);
      setInputPDBFile(null);
    }
  };

  const handleChain1Change = (event) => {
    setChain1(event.target.value);
  };

  const handleChain2Change = (event) => {
    setChain2(event.target.value);
  };

  const handleIsAuthChainChange = (event) => {
    setIsAuthChain(event.target.checked);
  };

  const handleIsAuthResidueChange = (event) => {
    setIsAuthResidue(event.target.checked);
  };

  const handleECutoffChange = (event) => {
    // Digits, an optional decimal point and an optional exponent, so partial input like "1e-" can be typed.
    // No leading sign: E-values are positive.
    if (/^\d*\.?\d*([eE][-+]?\d*)?$/.test(event.target.value)) {
      setECutoff(event.target.value);
    }
  };

  const handleThetaChange = (event) => {
    setTheta(event.target.value);
  }

  const handleMaxContGapsChange = (event) => {
    if (((!isNaN(event.target.value)) || event.target.value === '')) {
      setMaxContGaps(event.target.value);
    }
  };

  const handleDistThreshChange = (event) => {
    if ((!isNaN(event.target.value) || event.target.value === '') && (!event.target.value.includes('-'))) {
      setDistThresh(event.target.value);
    }
  };

  const handleCaOnlyChange = (event) => {
    setCaOnly(event.target.checked);
  };

  const handleAnalysisMethodChange = (event) => {
    setAnalysisMethod(event.target.value);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitError('');
    try {
      await submitJob();
    } catch (error) {
      setSubmitError(error.message);
    }
  };

  const submitJob = async () => {
    // Here you can handle the submission logic, such as sending data to an API
    // console.log("Submitted data:", { inputMSA, selectedFileTypes });
    // console.log("Submitted data:", { inputPDBID, selectedPDBTypes });
    // console.log("CA ONLY: " + caOnly);
    // console.log("THETA: " + theta);
    // console.log("THRESHOLD: " + distThresh);
    // console.log("E: " + ECutoff)
    // console.log("Max Gaps: " + maxContGaps)

    // console.log(chain1);
    // console.log(chain2);
    // console.log(isAuth);
    // Reset fields or provide feedback as needed
    //const msaTask = await generateMsa(inputValue);
    //const dcaTask = await computeDca(msaTask.id);

    //No error checking yet...

    let msaId = null;
    if (selectedFileTypes.Seed) {
      const msaTask = await generateMsa({
        seed: inputMSA,
        ECutoff: Number(ECutoff) || undefined,
        maxGaps: Number(maxContGaps) || undefined
      });
      msaId = msaTask.id;
      if (localStorage.getItem('tasks')) {
        let tasks = JSON.parse(localStorage.getItem('tasks'));
        tasks.push({ id: msaTask.id, expires: msaTask.expires, isSimulation: false });
        localStorage.setItem('tasks', JSON.stringify(tasks));
      }
      else {
        localStorage.setItem('tasks', JSON.stringify([{ id: msaTask.id, expires: msaTask.expires, isSimulation: false }]));
      }
    } else {
      const msa = await uploadMsa({ msa: inputFile });
      msaId = msa.id;

    }


    let pdbId = null;
    if (inputPDBFile) {
      if (selectedPDBTypes.CIF === true) {
        const pdb = await uploadPDB({ pdbFile: inputPDBFile, pdbFileType: "cif" });
        pdbId = pdb.id;
      }
      else {
        const pdb = await uploadPDB({ pdbFile: inputPDBFile, pdbFileType: "pdb" });
        pdbId = pdb.id;
      }
    }
    else {
      pdbId = inputPDBID;
    }

    const dcaTask = await computeDca({
      msaId,
      theta: Number(theta)
    });
    console.log("DCA ID: " + dcaTask);
    const residuesTask = await mapResidues({
      dcaId: dcaTask.id,
      pdbId: pdbId,
      isCIF: selectedPDBTypes.CIF,
      chain1: chain1,
      chain2: chain2 || chain1,
      authChainIdSupplied: isAuthChain,
      authResidueIdSupplied: isAuthResidue
    });

    const contactsTask = await generateContacts({
      pdbId: pdbId,
      caOnly: caOnly,
      distThresh: Number(distThresh),
      isCIF: selectedPDBTypes.CIF,
      authChainIdSupplied: isAuthChain,
      authResidueIdSupplied: isAuthResidue
    });
    if (localStorage.getItem('tasks')) {
      let tasks = JSON.parse(localStorage.getItem('tasks'));
      tasks.push({ id: dcaTask.id, expires: dcaTask.expires, contactsId: contactsTask.id, mappedId: residuesTask.id, isSimulation: false });
      localStorage.setItem('tasks', JSON.stringify(tasks));
      console.log(dcaTask.id);
      console.log(contactsTask.id);
      console.log(residuesTask.id);
    }
    const url = '/coevolving-pairs-results/?structure_contacts=' + contactsTask.id + '&mapped_di=' + residuesTask.id;
    window.open(url, '_blank');
  };
  useEffect(() => {
    console.log(selectedFileTypes.Seed)
  }, [selectedFileTypes])
  return (
    <>
      <UnifiedTopBar />
      <ThemeProvider theme={theme}>
        <form onSubmit={handleSubmit}>
          <div style={{ marginTop: '50px' }}>
            <Tooltip title='Here, a user may supply a sequence corresponding to a complete protein or a portion of that protein and identify which residue sites may be directly coupled with others.
        A Multiple Sequence Alignment provided or produced by a seed sequence that has been supplied is used as input for the coevolutionary model chosen.
        Finally, the pairs are returned, mapped to the protein structure of interest.'>
              <Button variant='text'
                sx={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  minWidth: 0,
                  textTransform: 'none',
                  color: 'inherit',
                  boxShadow: 'none',
                  fontSize: '40px',
                  fontWeight: 'bold'
                }}
              >
                Coevolving Pairs - Direct Coupling Analysis (DCA)
              </Button>
            </Tooltip>
          </div>
          <div style={{ marginTop: "40px" }}>
            <MSAInput
              inputType={selectedFileTypes.Seed ? 'Seed' : 'MSA'}
              inputMSA={selectedFileTypes.Seed ? inputMSA : inputFile}
              handleInputMSAChange={handleInputMSAChange}
              handleFileTypeChange={handleFileTypeChange}
              seedError={seedError}
            />
          </div>
          <div style={{ marginTop: '40px' }}>
            <PDBInput
              inputPDBID={inputPDBID}
              inputPDBFile={inputPDBFile}
              selectedPDBTypes={selectedPDBTypes}
              handleInputPDBChange={handleInputPDBChange}
              handlePDBChange={handlePDBChange}
            />
          </div>
          <div>
            <h3 style={{ marginTop: '40px' }}>PDB Settings</h3>
            <PDBSettings
              distThresh={distThresh} handleDistThreshChange={handleDistThreshChange} caOnly={caOnly} handleCaOnlyChange={handleCaOnlyChange}
              chain1={chain1} handleChain1Change={handleChain1Change} chain2={chain2} handleChain2Change={handleChain2Change}
              isAuthChain={isAuthChain} handleIsAuthChainChange={handleIsAuthChainChange} isAuthResidue={isAuthResidue} handleIsAuthResidueChange={handleIsAuthResidueChange}
              selectedPDBTypes={selectedPDBTypes} />
            <AdvancedSettings
              caSettings={
                <>
                  <p style={{ justifyContent: 'center', display: 'flex', color: prefersDarkScheme.matches && '#fdf7f3' }}>Coevolutionary Analysis Method</p>
                  <Box sx={{ display: 'flex', justifyContent: 'center', }}>
                    <Select
                      labelId="coevolutionary-analysis-method"
                      id="analysis-method-select"
                      value={analysisMethod}
                      onChange={handleAnalysisMethodChange}
                      variant="filled"
                      sx={{
                        minWidth: '100px',
                        marginTop: '15px',
                        height: '48px',
                        ...(prefersDarkScheme.matches && {
                          backgroundColor: '#333',
                          color: '#fdf7f3',
                          '& .MuiSelect-icon': {
                            color: '#fdf7f3',
                          },
                        }),
                      }}
                      inputProps={{
                        sx: {
                          padding: '10px 12px',
                        }
                      }}
                      MenuProps={{
                        PaperProps: {
                          sx: {
                            ...(prefersDarkScheme.matches && {
                              backgroundColor: '#333',
                              color: '#fdf7f3',
                            }),
                          },
                        },
                      }}
                    >
                      <MenuItem
                        value={'mfDCA'}
                        sx={prefersDarkScheme.matches && {
                          backgroundColor: '#333',
                          color: '#fdf7f3',
                        }}
                      >
                        mean-field DCA
                      </MenuItem>

                      <MenuItem
                        value={''}
                        sx={prefersDarkScheme.matches && {
                          backgroundColor: '#333',
                          color: '#fdf7f3',
                        }}
                      >
                        More to Come!
                      </MenuItem>
                    </Select>
                  </Box>

                  {analysisMethod === 'mfDCA' && (
                    <MFDCASettings ECutoff={ECutoff} eCutoffError={eCutoffError} handleECutoffChange={handleECutoffChange} defaultTheta={defaultTheta} theta={theta} handleThetaChange={handleThetaChange} />)
                  }
                </>
              }
              msaSettings={
                <Box>
                  <div style={{ display: 'flex', justifyContent: 'center' }}>
                    <p style={{ width: '40vh', textAlign: 'center', color: prefersDarkScheme.matches && '#fdf7f3' }}>Max Number of Continuous Gaps (as percentage of MSA length):</p>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'center', marginTop: '15px' }}>
                    <Slider
                      defaultValue={defaultMaxGaps}
                      value={maxContGaps}
                      onChange={handleMaxContGapsChange}
                      step={1}
                      min={1}
                      max={100}
                      style={{ width: '40%' }}
                    />

                    <p style={{ color: prefersDarkScheme.matches ? '#fdf7f3' : 'rgba(50, 50, 50, 0.4)', alignContent: 'center', marginLeft: '10px' }}>{maxContGaps}</p>
                  </div>
                </Box>
              }
              renderMSA={selectedFileTypes.Seed}
            ></AdvancedSettings>

            <Button type="submit" variant="contained" color="primary" sx={{ mt: 2, margin: '10px 20px' }} disabled={!isFormValid}>
              Submit
            </Button>
            {submitError && (
              <p style={{ color: '#d32f2f', whiteSpace: 'pre-line' }}>{submitError}</p>
            )}
          </div>
        </form>
      </ThemeProvider>
    </>
  );
}



export default CoevolvingPairs;